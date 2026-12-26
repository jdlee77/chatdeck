// Night View (part "nightview", specs/night-view.md): a dark, dimmable picture of a Night Shift at work, over the whole window. It only shows;
// bin/nightdesk.mjs view works out what. Coordination's map is the example for its look.
import { View, div, PathBuilder } from "gpui-kit";
import { h_flex, v_flex, SliderState, Slider, SliderTrack, SliderIndicator, SliderThumb } from "gpui-base";
import { props, closeOverlay, settings } from "herdr";
import { S, setS, mono, dot } from "./common.js";
import { ask, left, openNight } from "./night.js";

// Its own colours: it is dark whatever the theme is.
const C = { bg: "#0b0d10", box: "#15181c", border: "#2a2f36", line: "#4a5058", text: "#e8e9eb", muted: "#a9adb3", dim: "#7d838b", accent: "#3b82f6", work: "#e3b341", done: "#6ea8fe", lead: "#4c3f91" };
export const MIN = 25, LOW = 8000, CONTROLS = 4000, SLEEPS = [1, 2, 5, 10], SLEEP = 2;
/** Minutes without the mouse until everything is black, so nothing can burn into the screen. There is no "never". */
export const sleepAfter = (v) => (SLEEPS.includes(v) ? v : SLEEP);
export const asleep = (moved, minutes, now) => now - moved >= sleepAfter(minutes) * 60000;
/** How dark the sheet over the picture is, for a slider at v (MIN to 100). It never hides everything. */
export const shade = (v) => { const a = Math.round((1 - Math.max(MIN, Math.min(100, Number(v) || 100)) / 100) * 255); return "#000000" + a.toString(16).padStart(2, "0"); };
/** The picture moves a few pixels every two minutes, so nothing stays in one place all night. */
export const drift = (now) => { const i = Math.floor(now / 120000) % 8; return [[0, 0], [6, 3], [10, 8], [5, 12], [0, 8], [-6, 10], [-10, 4], [-5, 0]][i]; };
/** How much bigger than its base size everything is drawn: a big screen is looked at from further away. */
export const scale = (W, H) => Math.max(0.8, Math.min(2, W / 1100, H / 700));
/** Where everything goes in a picture of W by H: the Lead in the middle, the workers on an ellipse around it. */
export function places(n, W, H, k = 1) {
  const box = { w: Math.min(290 * k, W * 0.31), h: 116 * k }, L = 150 * k, cx = W / 2, cy = H / 2, rx = Math.max(0, Math.min(W / 2 - box.w / 2 - 16, 470 * k)), ry = Math.max(0, Math.min(H / 2 - box.h / 2 - 12, 250 * k));
  // One or two sit beside the Lead; three and four take the corners.
  const at = n === 1 ? [0] : n === 2 ? [Math.PI, 0] : n === 3 ? [Math.PI * 1.2, -Math.PI * 0.2, Math.PI / 2] : [Math.PI * 1.22, -Math.PI * 0.22, Math.PI * 0.78, Math.PI * 0.22];
  return { box, L, cx, cy, at: at.slice(0, n).map((a) => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]) };
}
const WORD = { done: "Done", now: "Working on", parked: "Parked for you" };
export const tick = (list, now) => (list?.length ? list[Math.floor(now / 6000) % list.length] : null);
const STATE = { working: "working", review: "with the lead", free: "waiting" };

export class NightView extends View {
  init(_p, cx) {
    this.p = props() ?? {}; this.v = null; this.size = null; this.moved = Date.now(); this.shown = true; this.black = false; this.at = null;
    this.dim = SliderState.new({ min: MIN, max: 100, step: 1, value: Math.max(MIN, S("nightDim", 70)) });
    this.dim.on("change", (_v, cx) => { this.moved = Date.now(); cx.notify(); });
    this.dim.on("release", (v) => { setS("nightDim", Array.isArray(v) ? v[0] : v); });
    cx?.spawn(async (cx) => { await this.look(cx); });
    cx?.timer?.every?.(3000, (cx) => { cx.spawn(async (cx) => { await this.look(cx); }); });
    cx?.timer?.every?.(1000, (cx) => { const was = this.black; this.shown = Date.now() - this.moved < CONTROLS; this.black = asleep(this.moved, S("nightSleep", SLEEP), Date.now()); if (!this.black || !was) cx.notify(); });
  }
  async look(cx) {
    setS("nightViewAt", Date.now()); // pollNight leaves the briefing closed while this is fresh
    if (this.busy) return; this.busy = true;
    try { const v = await ask("view", this.v?.dir ? { dir: this.v.dir } : {}, 20000); if (v?.phase) this.v = v; } finally { this.busy = false; }
    cx.notify();
  }
  // A mouse on a desk can report a move without having moved: only a few pixels away from where it lay counts.
  move(at, cx) { if (!at || !this.at || Math.abs(at.x - this.at.x) + Math.abs(at.y - this.at.y) > 3) { this.at = at ?? null; this.wake(cx); } }
  wake(cx) { this.moved = Date.now(); if (!this.shown || this.black) { this.shown = true; this.black = false; cx.notify(); } }
  leave() { setS("nightViewAt", 0); closeOverlay(this.p.overlay); }

  render() {
    const now = Date.now(), v = this.v, val = this.dim.value(), level = Array.isArray(val) ? val[0] : val;
    const root = div().id("nightview").relative().size_full().overflow_hidden().bg(C.bg)
      .on_size_change((s, cx) => { const z = Number(settings().zoom) || 1, W = s.width / z, H = s.height / z; if (!this.size || Math.abs(W - this.size.W) > 2 || Math.abs(H - this.size.H) > 2) { this.size = { W, H }; cx.notify(); } })
      .on_mouse_move((e, cx) => this.move(e?.position, cx));
    // Only plain black, the shift's end included. It keeps looking, so what comes back is up to date.
    if (this.black) return root.bg("#000000").on_click((_e, cx) => this.wake(cx));
    if (this.size) { const [dx, dy] = drift(now); root.child(div().absolute().left(dx).top(dy).w(this.size.W).h(this.size.H).child(this.picture(v, now, this.size.W, this.size.H))); }
    root.child(div().absolute().top(0).left(0).size_full().bg(shade(level)));
    const over = v && (v.phase === "over" || v.phase === "none");
    // Stacked in the corner, so the meters beside it stay readable.
    if (this.shown || over) root.child(v_flex().id("nv-controls").absolute().top(8).right(10).px(8).py(6).rounded(8).bg(C.bg).gap(6).items_end()
      .child(h_flex().gap(10)
        .when(v?.phase === "over", (e) => e.child(this.button("nv-brief", "Open briefing", () => { const dir = v.dir; this.leave(); openNight({ dir }); })))
        .child(this.button("nv-close", "Close", () => this.leave())))
      .when(this.shown, (e) => e.child(this.slider()).child(this.sleeper())));
    return root;
  }
  button(id, name, go) { return div().id(id).tooltip(id === "nv-brief" ? "Opens the Morning Briefing of this shift." : "Leaves Night View. The shift goes on.").flex_none().h(30).px(13).rounded(7).border(1).border_color(C.border).bg(C.box).text_size(13).text_color(C.muted).flex().items_center().cursor_pointer().hover((h) => h.text_color(C.text)).on_click(go).child(name); }
  sleeper() {
    const now = sleepAfter(S("nightSleep", SLEEP));
    return h_flex().id("nv-sleep").tooltip("The screen goes black when the mouse hasn't moved for this long, so nothing burns in. Move the mouse to see it again.").gap(4).items_center().child(div().mr(4).text_size(12.5).text_color(C.dim).child("Black after"))
      .children(SLEEPS.map((m) => div().id("nv-sleep-" + m).px(6).h(24).flex().items_center().rounded(6).text_size(12.5).text_color(m === now ? C.text : C.dim).when(m === now, (e) => e.bg(C.border)).cursor_pointer().hover((h) => h.text_color(C.text)).on_click((_e, cx) => { setS("nightSleep", m); this.wake(cx); cx.notify(); }).child(String(m))))
      .child(div().text_size(12.5).text_color(C.dim).child("min"));
  }
  slider() {
    const d = this.dim;
    return h_flex().id("nv-dim").gap(10).items_center().child(div().text_size(12.5).text_color(C.dim).child("Brightness")).child(div().w(150).child(Slider.new(d).child(SliderTrack.new(d).flex().items_center().h(24).w_full()
      .child(SliderIndicator.new(d).relative().w_full().h(4).rounded(2).bg(C.border).range_style((f) => f.rounded(2).bg(C.dim)).child(SliderThumb.new(d).size(14).rounded(7).bg(C.muted).ml(-7).mt(-5))))));
  }
  picture(v, now, W, H) {
    const k = scale(W, H), all = v_flex().size_full(), TOP = Math.round(96 * k), FOOT = Math.round(72 * k), h = Math.max(200, H - TOP - FOOT);
    const stat = (n, name, color) => v_flex().items_center().gap(2).child(div().font_family(mono).text_size(26 * k).text_color(color ?? C.text).child(String(n))).child(div().text_size(12.5 * k).text_color(C.dim).child(name));
    const stats = h_flex().id("nv-stats").flex_none().h(TOP).pt(18 * k).pl(28 * k).gap(34 * k).items_start();
    if (v?.lead) {
      if (v.phase !== "over") stats.child(stat(left(v.end - now), "left"));
      stats.child(stat(v.done, "done", C.done)).when(v.phase !== "over", (e) => e.child(stat(v.working, "being worked on", C.work))).child(stat(v.parked, "parked for you"));
      for (const [id, name] of [["five", "5-hour limit"], ["week", "Weekly limit"]]) stats.child(this.meter(id, name, v.meters?.[id], v.phase === "over", k));
    }
    all.child(stats);
    if (v?.lead) all.child(this.map(v, now, W, h, k)); else all.child(v_flex().h(h).items_center().justify_center().child(div().text_size(16 * k).text_color(C.muted).child(!v ? "Looking…" : v.phase === "starting" ? "Checking the guard and running the project's tests…" : v.outcome?.why ? "The shift didn't start: " + v.outcome.why : "No Night Shift is running.")));
    const say = v?.phase === "over" ? "Shift finished: " + v.done + " done, " + v.parked + " parked" + (/went wrong|cut off/.test(v.why ?? "") ? ". It broke off early; the briefing says why." : "") : v?.phase === "closing" ? "Clocking out: writing the briefing" : null, it = say ? null : tick(v?.ticker, now);
    return all.child(h_flex().id("nv-ticker").flex_none().h(FOOT).px(28).gap(12).items_center().justify_center()
      .when(Boolean(say), (e) => e.child(div().text_size(17 * k).text_color(C.text).child(say ?? "")))
      .when(Boolean(it), (e) => e.child(div().flex_none().text_size(15 * k).text_color(it?.kind === "done" ? C.done : it?.kind === "now" ? C.work : C.dim).child(WORD[it?.kind] ?? "")).child(div().min_w(0).truncate().text_size(15 * k).text_color(C.muted).child(it?.title ?? ""))));
  }
  // How full a limit is, with a mark where this shift stops.
  meter(id, name, m, over, k) {
    const w = 190 * k, near = m && m.stop != null && m.stop - m.p <= 5, color = near || (m && m.p >= 90) ? C.work : C.accent, at = (p) => Math.round(w * Math.max(0, Math.min(100, p)) / 100);
    const note = !m ? "not known yet" : [m.up != null ? "up " + m.up + "% " + (over ? "in this shift" : "since the start") : null, m.stop != null && !over ? "stops at " + m.stop + "%" : null].filter(Boolean).join(", ");
    return v_flex().id("nv-" + id).flex_none().w(w).gap(6 * k).pt(5 * k)
      .child(h_flex().items_center().child(div().flex_1().text_size(12.5 * k).text_color(C.dim).child(name)).child(div().font_family(mono).text_size(14 * k).text_color(C.text).child(m ? m.p + "%" : "–")))
      .child(div().relative().w(w).h(6 * k).rounded(3 * k).bg(C.border).when(Boolean(m), (e) => e.child(div().absolute().left(0).top(0).h(6 * k).w(at(m.p)).rounded(3 * k).bg(color)))
        .when(m?.stop != null && !over, (e) => e.child(div().absolute().left(Math.max(0, at(m.stop) - 1)).top(-3 * k).w(2).h(12 * k).bg(C.text))))
      .when(Boolean(note), (e) => e.child(div().truncate().text_size(11 * k).text_color(C.dim).child(note)));
  }
  map(v, now, W, H, k) {
    const p = places(v.workers.length, W, H, k), el = div().relative().w(W).h(H), nodes = [];
    v.workers.forEach((w, i) => {
      const [x, y] = p.at[i], lit = v.phase !== "over" && now - w.last < LOW;
      el.child(div().absolute().top(0).left(0).w(W).h(H).child(globalThis.window.paint_path(PathBuilder.stroke(k * 1.5 + Math.min(6, w.passes * 0.45)).move_to(p.cx, p.cy).line_to(x, y).build(), lit ? C.accent : C.line)));
      // The number sits on the part of the line between the Lead's edge and the box's.
      const dx = x - p.cx, dy = y - p.cy, len = Math.hypot(dx, dy) || 1, edge = Math.min(p.box.w / 2 / (Math.abs(dx) / len || 1e-6), p.box.h / 2 / (Math.abs(dy) / len || 1e-6)), at = (p.L / 2 + Math.max(p.L / 2, len - edge)) / 2 / len;
      if (w.passes) nodes.push(div().absolute().left(Math.round(p.cx + dx * at - 17 * k)).top(Math.round(p.cy + dy * at - 12 * k)).w(34 * k).h(24 * k).rounded_full().border(1).border_color(lit ? C.accent : C.border).bg(C.bg).flex().items_center().justify_center().font_family(mono).text_size(12 * k).text_color(C.muted).child(String(w.passes)));
      const color = w.state === "working" ? C.work : w.state === "review" ? C.done : C.dim;
      nodes.push(v_flex().id("nv-w" + (i + 1)).absolute().left(Math.round(x - p.box.w / 2)).top(Math.round(y - p.box.h / 2)).w(p.box.w).h(p.box.h).px(14 * k).py(11 * k).gap(4 * k).rounded(12).border(1).border_color(w.state === "working" ? "#5b6470" : C.border).bg(C.box)
        .child(h_flex().gap(8).items_center().child(dot(color, 8 * k)).child(div().text_size(14.5 * k).font_semibold().text_color(C.text).child(w.name)).child(div().text_size(12.5 * k).text_color(color).child(v.phase === "over" ? "finished" : STATE[w.state])).child(div().flex_1()).child(div().font_family(mono).text_size(11 * k).text_color(C.dim).child(w.model)))
        .when(Boolean(w.title), (e) => e.child(div().h(38 * k).overflow_hidden().text_size(13 * k).line_height(1.45).text_color(C.muted).child(w.title ?? "")))
        .when(Boolean(w.step), (e) => e.child(div().truncate().text_size(12.5 * k).text_color(color).child(w.step ?? ""))));
    });
    nodes.push(v_flex().id("nv-lead").absolute().left(Math.round(p.cx - p.L / 2)).top(Math.round(p.cy - p.L / 2)).size(p.L).rounded_full().border(2).border_color(C.lead).bg(C.box).items_center().justify_center().gap(4)
      .child(dot(v.lead.busy ? C.work : C.dim, 9 * k)).child(div().text_size(17 * k).font_semibold().text_color(C.text).child("lead")).child(div().font_family(mono).text_size(11 * k).text_color(C.dim).child(v.lead.model))
      .child(div().w(p.L - 28 * k).text_center().text_size(12 * k).line_height(1.35).text_color(v.lead.busy ? C.work : C.dim).child(v.lead.step ?? (v.phase === "over" ? "finished" : v.phase === "work" ? "waiting for the workers" : "getting ready"))));
    return el.children(nodes);
  }
}
