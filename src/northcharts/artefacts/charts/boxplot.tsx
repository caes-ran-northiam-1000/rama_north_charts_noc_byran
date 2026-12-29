import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { formatSmart, niceRange, stableJitter, truncate, type Size } from "../geometry";
import { boxStats, groupValues, type BoxStats } from "../stats";
import type { RenderInput } from "../types";
import { FONT, TEXT_MUTED, accessibleChildren, title } from "./common";
import { axisLabel, axisTitles, emptyNote, frame, linear, yGrid } from "./axes";

interface Group {
  label: string;
  values: number[];
  stats: BoxStats;
}

function toGroups(input: RenderInput): Group[] {
  const groups: Group[] = [];
  for (const g of groupValues(input.points)) {
    const stats = boxStats(g.values);
    if (stats) groups.push({ label: g.label, values: g.values, stats });
  }
  return groups;
}

export function describeBoxplot(input: RenderInput): string {
  const groups = toGroups(input);
  const heading = input.style.title ? `Box plot "${input.style.title}"` : "Box plot";
  if (groups.length === 0) return `${heading} with no data.`;
  const total = groups.reduce((s, g) => s + g.stats.n, 0);
  const top = groups.reduce((a, b) => (b.stats.median > a.stats.median ? b : a), groups[0]);
  return `${heading} of ${total} values in ${groups.length} groups. Highest median: ${top.label}, ${formatSmart(top.stats.median, input.unit)}.`;
}

/**
 * One box per repeated label. Groups under four values are shown as plain dots,
 * because quartiles of three numbers would claim more than the data supports.
 */
export function renderBoxplot(input: RenderInput, size: Size): ReactElement {
  const { style, axes } = input;
  const description = describeBoxplot(input);
  const groups = toGroups(input);
  const box = frame(size, Boolean(style.title || style.subtitle), { left: 66, bottom: 84 });
  const elements: ReactElement[] = [];

  if (groups.length === 0) {
    elements.push(emptyNote(size, "Nothing to plot yet."));
  } else {
    const yr = niceRange(groups.flatMap((g) => g.values));
    const sy = linear(yr.min, yr.max, box.y + box.height, box.y);
    const slot = box.width / groups.length;
    const boxW = Math.min(64, slot * 0.55);
    elements.push(...yGrid(box, yr.ticks, sy));
    elements.push(...axisTitles(box, size, "", axisLabel(axes?.measure)));
    let jitterIndex = 0;

    groups.forEach((g, i) => {
      const cx = box.x + slot * i + slot / 2;
      const colour = seriesColour(style.palette, i);
      const s = g.stats;
      if (s.n >= 4) {
        const cap = boxW * 0.4;
        elements.push(
          <g key={`g-${i}`}>
            <line x1={cx} x2={cx} y1={sy(s.lowerWhisker)} y2={sy(s.q1)} stroke={colour} strokeWidth={1.6} />
            <line x1={cx} x2={cx} y1={sy(s.q3)} y2={sy(s.upperWhisker)} stroke={colour} strokeWidth={1.6} />
            <line x1={cx - cap / 2} x2={cx + cap / 2} y1={sy(s.lowerWhisker)} y2={sy(s.lowerWhisker)} stroke={colour} strokeWidth={1.6} />
            <line x1={cx - cap / 2} x2={cx + cap / 2} y1={sy(s.upperWhisker)} y2={sy(s.upperWhisker)} stroke={colour} strokeWidth={1.6} />
            <rect x={cx - boxW / 2} y={sy(s.q3)} width={boxW} height={Math.max(1, sy(s.q1) - sy(s.q3))} fill={colour} fillOpacity={0.22} stroke={colour} strokeWidth={1.6}>
              <title>{`${g.label}: n ${s.n}, median ${formatSmart(s.median)}, quartiles ${formatSmart(s.q1)} to ${formatSmart(s.q3)}, mean ${formatSmart(s.mean)}`}</title>
            </rect>
            <line x1={cx - boxW / 2} x2={cx + boxW / 2} y1={sy(s.median)} y2={sy(s.median)} stroke={colour} strokeWidth={3} />
            <path d={`M ${cx} ${sy(s.mean) - 5} L ${cx + 5} ${sy(s.mean)} L ${cx} ${sy(s.mean) + 5} L ${cx - 5} ${sy(s.mean)} Z`} fill="#ffffff" stroke={colour} strokeWidth={1.4} />
            {s.outliers.map((o, k) => (
              <circle key={`o-${k}`} cx={cx} cy={sy(o)} r={3.6} fill="none" stroke={colour} strokeWidth={1.4} />
            ))}
          </g>,
        );
      }
      if (style.showValues || s.n < 4) {
        g.values.forEach((v) => {
          const dx = stableJitter(jitterIndex) * boxW * 0.7;
          jitterIndex += 1;
          elements.push(<circle key={`d-${i}-${jitterIndex}`} cx={cx + dx} cy={sy(v)} r={2.8} fill={colour} fillOpacity={0.6} />);
        });
      } else {
        jitterIndex += g.values.length;
      }
      elements.push(
        <text key={`l-${i}`} x={cx} y={box.y + box.height + 16} textAnchor="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
          {truncate(g.label, Math.max(4, Math.floor(slot / 6.4)))}
        </text>,
        <text key={`n-${i}`} x={cx} y={box.y + box.height + 30} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>
          {`n = ${s.n}`}
        </text>,
      );
    });

    elements.push(
      <text key="cap" x={box.x + box.width / 2} y={box.y + box.height + 56} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>
        Box: quartiles. Thick line: median. Diamond: mean. Whiskers: 1.5 × IQR. Open circles: outliers.
      </text>,
    );
  }

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="boxplot">
      {accessibleChildren(style.title, description)}
      {title(style.title, size.width, style.subtitle)}
      {elements}
    </svg>
  );
}
