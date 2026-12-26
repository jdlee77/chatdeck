// The Profiles page of the Night Shift window (lib/night.js): the list, and one profile to change. bin/nightdesk.mjs keeps them; the rules are in
// bin/profiles.mjs. It is reached from the start form, which keeps what was typed there.
import { div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, Textarea, TextareaState } from "gpui-base";
import { btn } from "./nighttips.js";
import { ask } from "./night.js";
import { duration, minutesOf, percentOf, profileLine, profileTrouble, freeName, FIRST_PROFILES } from "../bin/profiles.mjs";
export function profileInputs(v) {
  const inp = (placeholder) => InputState.new({ placeholder });
  v.pf = { name: inp("Name"), minutes: inp("3 h"), week: inp("15"), five: inp("no limit"), speakUp: inp("never"), notes: TextareaState.new({ placeholder: "For every shift with this profile, e.g. only tests and documentation" }) };
}
export function openProfiles(v, cx) { v.mode = "profiles"; v.edit = null; v.drop = null; v.msg = null; v.menu = false; cx.notify(); }
function open(v, p, cx) {
  v.edit = { ...p }; v.drop = null; v.msg = null;
  v.pf.name.set_value(p.name); v.pf.minutes.set_value(duration(p.minutes)); v.pf.week.set_value(String(p.week)); v.pf.five.set_value(p.five == null ? "" : String(p.five)); v.pf.speakUp.set_value(p.speakUp == null ? "" : String(p.speakUp)); v.pf.notes.set_value(p.notes ?? "");
  cx.notify();
}
/** What is on the page, as a profile. */
export const typed = (v) => ({ ...v.edit, name: v.pf.name.value().trim(), minutes: minutesOf(v.pf.minutes.value()), week: percentOf(v.pf.week.value()), five: percentOf(v.pf.five.value()), speakUp: percentOf(v.pf.speakUp.value()), notes: v.pf.notes.value().trim() });
const took = (v, r) => { v.profiles = r.profiles; if (!r.profiles.some((p) => p.id === v.profile)) v.profile = (r.profiles.find((p) => p.id === "overnight") ?? r.profiles[0]).id; };

export function drawProfiles(v, t, body, foot, text) {
  if (v.edit) return drawOne(v, t, body, foot, text);
  body.child(text("A profile is how a shift runs, and fits any project. The commands it may run and what to leave alone stay with each project."));
  for (const p of v.profiles ?? []) {
    const ends = v.drop === p.id;
    body.child(v_flex().id("np-" + p.id).flex_none().px(12).py(10).gap(8).rounded(8).border(1).border_color(t.border)
      .child(v_flex().gap(2).child(div().text_size(13.5).font_semibold().text_color(t.foreground).child(p.name)).child(div().text_size(12).line_height(1.4).text_color(t.dim).child(profileLine(p))))
      .child(ends
        ? h_flex().gap(8).items_center().child(div().flex_1().min_w(0).text_size(12.5).text_color(t.blocked).child("Delete " + p.name + "? Projects that use it get another profile."))
          .child(btn(t, "np-no-" + p.id, "Keep it", (_e, cx) => { v.drop = null; cx.notify(); }))
          .child(btn(t, "np-yes-" + p.id, "Delete", (_e, cx) => v.act("Deleting…", cx, async () => { const r = await ask("profile-delete", { id: p.id }); v.drop = null; if (r?.ok) took(v, r); else v.msg = { bad: true, text: r?.why ?? "That didn't work." }; })))
        : h_flex().gap(8)
          .child(btn(t, "np-change-" + p.id, "Change", (_e, cx) => open(v, p, cx)))
          .child(btn(t, "np-copy-" + p.id, "Copy", (_e, cx) => open(v, { ...p, id: "", name: freeName(p.name.slice(0, 26) + " copy", v.profiles) }, cx)))
          .when(v.profiles.length > 1, (e) => e.child(btn(t, "np-delete-" + p.id, "Delete…", (_e, cx) => { v.drop = p.id; v.msg = null; cx.notify(); })))));
  }
  foot.push(btn(t, "np-new", "New profile", (_e, cx) => open(v, { ...FIRST_PROFILES[0], id: "", name: "" }, cx)), null, btn(t, "np-back", "Back", (_e, cx) => { v.mode = "form"; v.drop = null; v.msg = null; cx.notify(); }, "primary"));
}

function drawOne(v, t, body, foot) {
  const label = (x, el, note) => v_flex().flex_none().gap(5).child(div().text_size(12).text_color(t.dim).child(x)).child(el).when(Boolean(note), (e) => e.child(div().text_size(12).line_height(1.4).text_color(t.dim).child(note)));
  const box = (el, w) => (w ? div().w(w) : div().w_full()).px(9).py(5).rounded(7).border(1).border_color(t.border).bg(t.background).text_size(13).child(el);
  const chip = (n) => div().id("np-w" + n).flex_none().h(27).px(11).rounded_full().border(1).border_color(v.edit.workers === n ? t.accent : t.border).bg(v.edit.workers === n ? t.raised : "#00000000").text_size(12.5).text_color(t.foreground).flex().items_center().cursor_pointer().on_click((_e, cx) => { v.edit.workers = n; cx.notify(); }).child(String(n));
  body.child(label("Name", box(Input.new(v.pf.name), 280)));
  body.child(label("Workers", h_flex().gap(6).children([1, 2, 3, 4].map(chip)), "More workers get more done and use more of your Claude allowance."));
  body.child(label("Longest time", box(Input.new(v.pf.minutes), 130), "10 minutes to 8 hours, like 3 h or 45 min."));
  body.child(label("Share of your weekly limit (%)", box(Input.new(v.pf.week), 130), "1 to 50. The shift stops when usage has gone up by this much, your own use included."));
  body.child(label("Share of a 5-hour limit (%)", box(Input.new(v.pf.five), 130), "10 to 100, counted the same way. Empty means no limit: then it waits at a full 5-hour limit and carries on after the reset."));
  body.child(label("Speak up at (%)", box(Input.new(v.pf.speakUp), 130), "50 to 90. When your 5-hour limit is used this far, Chatdeck offers to prepare a Reset List. Empty means never. For now the After reset profile decides this for every project."));
  const on = v.edit.internet;
  body.child(h_flex().id("np-net").flex_none().gap(9).items_center().h(24).cursor_pointer().on_click((_e, cx) => { v.edit.internet = !on; cx.notify(); }).child(div().w(16).flex_none().text_size(13).text_color(on ? t.accent : t.dim).child(on ? "☑" : "☐")).child(div().flex_1().min_w(0).text_size(13).text_color(t.foreground).child("It may search and read the internet")));
  body.child(label("Standing notes (optional)", box(Textarea.new(v.pf.notes).h(54))));
  foot.push(null, btn(t, "np-cancel", "Cancel", (_e, cx) => { v.edit = null; v.msg = null; cx.notify(); }), btn(t, "np-save", "Save", (_e, cx) => {
    const p = typed(v), why = profileTrouble(p, v.profiles); if (why) { v.msg = { bad: true, text: why }; cx.notify(); return; }
    v.act("Saving…", cx, async () => { const r = await ask("profile-save", { profile: p }); if (r?.ok) { took(v, r); v.edit = null; } else v.msg = { bad: true, text: r?.why ?? "That didn't work." }; });
  }, "primary"));
}
