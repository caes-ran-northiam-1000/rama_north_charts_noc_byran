/**
 * Undo/redo over immutable state snapshots.
 *
 * - Every commit stores the previous state, so undo is a pointer move.
 * - Commits that share a groupKey within `groupWindowMs` merge into one step,
 *   so typing a word is one undo, not one per keystroke.
 * - Depth is bounded; the oldest steps are dropped first.
 * - Dirty tracking compares against the last state marked as saved.
 */
export interface CommitOptions {
  groupKey?: string;
  now?: number;
}

export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  private current: T;
  private saved: T;
  private lastGroupKey: string | undefined;
  private lastCommitAt = 0;

  constructor(
    initial: T,
    private readonly limit = 200,
    private readonly groupWindowMs = 800,
  ) {
    if (limit < 1) throw new RangeError("History limit must be at least 1.");
    this.current = initial;
    this.saved = initial;
  }

  get present(): T {
    return this.current;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get isDirty(): boolean {
    return this.current !== this.saved;
  }

  get depth(): number {
    return this.past.length;
  }

  commit(next: T, options: CommitOptions = {}): void {
    if (next === this.current) return;
    const now = options.now ?? Date.now();
    const sameGroup =
      options.groupKey !== undefined &&
      options.groupKey === this.lastGroupKey &&
      now - this.lastCommitAt <= this.groupWindowMs &&
      this.past.length > 0;

    if (!sameGroup) {
      this.past.push(this.current);
      if (this.past.length > this.limit) this.past.shift();
    }
    this.future = [];
    this.current = next;
    this.lastGroupKey = options.groupKey;
    this.lastCommitAt = now;
  }

  undo(): boolean {
    const previous = this.past.pop();
    if (previous === undefined) return false;
    this.future.push(this.current);
    this.current = previous;
    this.breakGroup();
    return true;
  }

  redo(): boolean {
    const next = this.future.pop();
    if (next === undefined) return false;
    this.past.push(this.current);
    this.current = next;
    this.breakGroup();
    return true;
  }

  markSaved(state: T = this.current): void {
    this.saved = state;
  }

  /** Replace the whole history, for example after loading or reloading a project. */
  reset(state: T): void {
    this.past = [];
    this.future = [];
    this.current = state;
    this.saved = state;
    this.breakGroup();
  }

  private breakGroup(): void {
    this.lastGroupKey = undefined;
    this.lastCommitAt = 0;
  }
}
