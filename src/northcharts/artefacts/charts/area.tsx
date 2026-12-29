import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import type { Size } from "../geometry";
import type { RenderInput } from "../types";
import { describeComparison } from "./common";
import { renderLine } from "./line";

export function describeArea(input: RenderInput): string {
  return describeComparison("Area chart", input).replace(/Largest:/, "Highest:");
}

/** Area chart: the line chart with the region under the line filled. */
export function renderArea(input: RenderInput, size: Size): ReactElement {
  return renderLine(input, size, {
    id: "area",
    filled: true,
    colour: seriesColour(input.style.palette, 0),
    description: describeArea(input),
  });
}
