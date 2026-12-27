// Drawing a team as a map: places, lines, message counts and the shapes of the lead and the members. Used by Coordination's graph (lib/coord.js)
// and Night View (lib/nightview.js). It knows no teams and no shifts: what a node says, its colours and its clicks are the caller's.
// k: how much bigger than its base size something is drawn.
import { div, PathBuilder } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { settings } from "herdr";
import { mono } from "./common.js";

export const LINE = "#4a5058", LEAD = "#4c3f7a"; // a quiet line, and the lead's ring
/** Keeps view.size ({ width, height } in logical px) at the element's real size. */
export const followSize = (view) => (s, cx) => {
  const z = Number(settings().zoom) || 1, width = s.width / z, height = s.height / z;
  if (!view.size || Math.abs(width - view.size.width) > 2 || Math.abs(height - view.size.height) > 2) { view.size = { width, height }; cx.notify(); }
};

// ---- places ----
export const onEllipse = (cx, cy, rx, ry, a) => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
export const boxAt = ([x, y], hw, hh) => ({ x: x - hw, y: y - hh, w: hw * 2, h: hh * 2 });
export const hits = (r, q, gap) => r.x < q.x + q.w + gap && q.x < r.x + r.w + gap && r.y < q.y + q.h + gap && q.y < r.y + r.h + gap;
/** The point at u (0 to 1) of a line; bend: the point a curved one leans to. */
const along = (a, b, bend, u) => [0, 1].map((i) => (bend ? (1 - u) * (1 - u) * a[i] + 2 * (1 - u) * u * bend[i] + u * u * b[i] : a[i] + (b[i] - a[i]) * u));
/** Where a count goes on its line: the first spot from the middle outward that is clear of every box, else the one that covers least. */
export function clearSpot(a, b, bend, label, boxes, k = 1) {
  const w = Math.max(24, label.length * 6.8 + 16) * k, h = 22 * k, cover = (r, q) => Math.max(0, Math.min(r.x + r.w, q.x + q.w) - Math.max(r.x, q.x)) * Math.max(0, Math.min(r.y + r.h, q.y + q.h) - Math.max(r.y, q.y));
  let spot = null, least = Infinity;
  for (const u of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.2, 0.8]) {
    const [x, y] = along(a, b, bend, u), r = { x: x - w / 2, y: y - h / 2, w, h };
    if (!boxes.some((q) => hits(r, q, 5))) return r;
    const o = boxes.reduce((s, q) => s + cover(r, q), 0);
    if (o < least) { least = o; spot = r; }
  }
  return spot;
}

// ---- shapes ----
/** More messages, a thicker line. */
export const lineWidth = (n, base = 1) => base + Math.min(6, n * 0.45);
/** A line over a picture of W by H. */
export function line(W, H, a, b, { width, color, dashed = false, bend = null }) {
  let pb = PathBuilder.stroke(width);
  if (dashed) pb = pb.dash_array([5, 4]);
  pb = pb.move_to(a[0], a[1]);
  pb = bend ? pb.curve_to(b[0], b[1], bend[0], bend[1]) : pb.line_to(b[0], b[1]);
  return div().absolute().top(0).left(0).w(W).h(H).child(globalThis.window.paint_path(pb.build(), color));
}
export const count = (spot, label, { border, bg, color }, k = 1) => div().absolute().left(Math.round(spot.x)).top(Math.round(spot.y)).h(22 * k).min_w(24 * k).px(7 * k).rounded_full().border(1).border_color(border).bg(bg)
  .font_family(mono).text_size(11 * k).text_color(color).flex().items_center().justify_center().child(label);
const at = (el, [x, y], hw, hh, border, bg) => el.absolute().left(Math.round(x - hw)).top(Math.round(y - hh)).border_color(border).bg(bg);
export const leadNode = (p, size, { border, bg }) => at(v_flex(), p, size / 2, size / 2, border, bg).size(size).rounded_full().border(2).items_center().justify_center();
export const cardNode = (p, w, hh, { border, bg }) => at(v_flex(), p, w / 2, hh, border, bg).w(w).rounded(14).border(1);
export const pillNode = (p, hw, hh, { border, bg }) => at(h_flex(), p, hw, hh, border, bg).px(10).gap(6).items_center().rounded_full().border(1);
