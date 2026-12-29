import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { formatSmart, niceExtent, truncate, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, TEXT, TEXT_MUTED, accessibleChildren, title } from "./common";
import { axisLabel, axisTitles, emptyNote, frame, linear, yGrid } from "./axes";

interface Item {
  label: string;
  value: number;
  err: number;
}

function toItems(input: RenderInput): Item[] {
  return input.points
    .filter((p) => p.value2 !== undefined && Number.isFinite(p.value2))
    .map((p) => ({ label: p.label, value: p.value, err: Math.abs(p.value2 as number) }));
}

export function describeBarError(input: RenderInput): string {
  const items = toItems(input);
  const heading = input.style.title ? `Bar chart with error bars "${input.style.title}"` : "Bar chart with error bars";
  if (items.length === 0) return `${heading} with no data.`;
  const top = items.reduce((a, b) => (b.value > a.value ? b : a), items[0]);
  const errName = input.axes?.measure2?.name ?? "error";
  return `${heading}, ${items.length} bars, error bars show plus or minus ${errName}. Largest: ${top.label}, ${formatSmart(top.value, input.unit)} ± ${formatSmart(top.err)}.`;
}

/** Vertical bars from zero with symmetric error bars. Negative values are supported. */
export function renderBarError(input: RenderInput, size: Size): ReactElement {
  const { style, axes } = input;
  const description = describeBarError(input);
  const items = toItems(input);
  const box = frame(size, Boolean(style.title || style.subtitle), { left: 66, bottom: 78 });
  const elements: ReactElement[] = [];

  if (items.length === 0) {
    elements.push(emptyNote(size, "Nothing to plot yet."));
  } else {
    const extent = niceExtent(items.flatMap((i) => [i.value - i.err, i.value + i.err]));
    const sy = linear(extent.min, extent.max, box.y + box.height, box.y);
    const slot = box.width / items.length;
    const barW = Math.min(72, slot * 0.62);
    elements.push(...yGrid(box, extent.ticks, sy));
    elements.push(...axisTitles(box, size, "", axisLabel(axes?.measure)));
    items.forEach((item, i) => {
      const cx = box.x + slot * i + slot / 2;
      const colour = seriesColour(style.palette, i);
      const zeroY = sy(0);
      const valueY = sy(item.value);
      const cap = Math.min(16, barW * 0.5);
      const upper = sy(item.value + item.err);
      const lower = sy(item.value - item.err);
      elements.push(
        <g key={`b-${i}`}>
          <rect x={cx - barW / 2} y={Math.min(zeroY, valueY)} width={barW} height={Math.max(1, Math.abs(zeroY - valueY))} fill={colour} fillOpacity={0.85} rx={3}>
            <title>{`${item.label}: ${formatSmart(item.value, input.unit)} ± ${formatSmart(item.err)}`}</title>
          </rect>
          <line x1={cx} x2={cx} y1={upper} y2={lower} stroke={TEXT} strokeWidth={1.6} />
          <line x1={cx - cap / 2} x2={cx + cap / 2} y1={upper} y2={upper} stroke={TEXT} strokeWidth={1.6} />
          <line x1={cx - cap / 2} x2={cx + cap / 2} y1={lower} y2={lower} stroke={TEXT} strokeWidth={1.6} />
          {style.showValues && slot >= 64 ? (
            <text x={cx} y={item.value >= 0 ? upper - 7 : lower + 15} textAnchor="middle" fontFamily={FONT} fontSize={11} fontWeight={600} fill={TEXT}>
              {`${formatSmart(item.value)} ± ${formatSmart(item.err)}`}
            </text>
          ) : null}
          <text x={cx} y={box.y + box.height + 16} textAnchor="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
            {truncate(item.label, Math.max(4, Math.floor(slot / 6.4)))}
          </text>
        </g>,
      );
    });
    elements.push(
      <text key="cap" x={box.x + box.width / 2} y={box.y + box.height + 48} textAnchor="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
        {`Error bars: ± ${axes?.measure2?.name ?? "error"}`}
      </text>,
    );
  }

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="bar-error">
      {accessibleChildren(style.title, description)}
      {title(style.title, size.width, style.subtitle)}
      {elements}
    </svg>
  );
}
