import type { CSSProperties } from "react";
import { color, elevation, font, radius } from "@/lib/theme";

/**
 * Where a learner writes: a well in the page, not another card. Wear it with
 * `className="at-field"`, which carries the focus ring and the placeholder.
 */
export const fieldStyle: CSSProperties = {
  width: "100%",
  padding: "13px 15px",
  borderRadius: radius.control,
  border: `1px solid ${color.hairlineStrong}`,
  background: color.field,
  boxShadow: elevation.well,
  color: color.ink,
  fontFamily: font.serif,
  fontSize: 17,
  lineHeight: 1.5,
};
