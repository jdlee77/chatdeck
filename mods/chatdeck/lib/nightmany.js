// Several projects one after another in the Night Shift window (specs/reset-shift.md, section 3): the page to choose their order and check what each
// may run, what comes next while one runs, and how each one went. bin/nightdesk.mjs checks it and bin/resetshift.mjs works through them.
import { div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { hc } from "herdr";
import { BIN, waiting } from "./common.js";
import { btn, tipped } from "./nighttips.js";
import { duration } from "../bin/profiles.mjs";
import { ask } from "./night.js";
import { openCards, openList } from "./nightlists.js";

const some = (n, w) => n + " " + w + (n === 1 ? "" : "s"), clock = (ms) => new Date(ms).toTimeString().slice(0, 5), inp = (placeholder) => InputState.new({ placeholder });
/** repos: the projects to begin with, in order. after: they start by themselves after the reset. */
export async function openMany(v, repos, after, cx) {
  v.mode = "many"; v.after = after; v.many = null; v.menu = false; v.msg = null; v.asked = repos; cx.notify();
  const got = await Promise.all(repos.map((folder) => ask("project", { folder }))); if (v.mode !== "many" || v.asked !== repos) return;
  v.many = got.map((pr, i) => {
    const s = pr?.settings ?? {}, off = inp("Folders or files to leave alone, separated by commas"), more = inp("Another command, e.g. npm run lint"), notes = inp("Notes for this project"); off.set_value((s.offLimits ?? []).join(", "));
    return { repo: pr?.repo ?? repos[i], name: pr?.name ?? repos[i].replace(/\\/g, "/").split("/").pop(), pr: pr ?? { bad: "Couldn't look at this project." }, off, more, notes, open: false, on: true,
      commands: [...new Set([...(s.commands ?? []), ...(pr?.suggested ?? [])])].map((line) => ({ line, fresh: Boolean(pr?.fresh?.includes(line)), on: !s.commands || s.commands.includes(line) || Boolean(pr?.fresh?.includes(line)) })) };
  });
  const first = got.find((p) => p?.profiles); v.profiles = first?.profiles ?? []; v.profile = (after ? first?.resetProfile : first?.profile) ?? null; v.until.set_value(first?.settings?.until ?? "7:00"); cx.notify();
}
const can = (x) => !x.pr.bad && Boolean(x.pr.list?.approved), going = (v) => (v.many ?? []).filter((x) => x.on && can(x));
const runs = (x) => [...x.commands.filter((c) => c.on).map((c) => c.line), ...(x.more.value().trim() ? [x.more.value().trim()] : [])];
function start(v, cx) {
  v.act(v.after ? "Setting it up…" : "Starting…", cx, async (cx) => {
    const r = await ask("reset-plan", { items: going(v).map((x) => ({ folder: x.repo, commands: runs(x), offLimits: x.off.value().split(","), notes: x.notes.value() })), profile: v.profile, after: v.after, ...(v.after ? {} : { until: v.until.value() }) });
    if (!r?.ok) { v.msg = { bad: true, text: r?.why ?? "That didn't work." }; return; }
    const h = await hc(["run", "--bg", "--name", v.after ? "reset-shift" : "night-shift", "--cwd", r.repo, "--no-parent", "--outlive-parent", "--no-notify", "--json", "--", "node", BIN() + "/resetshift.mjs", "wait", r.plan.id]).catch(() => null);
    if (!h || (h.code ?? 0) !== 0) { await ask("reset-cancel", { id: r.plan.id }); v.msg = { bad: true, text: "Herdr couldn't open a terminal for the shifts." }; return; }
    v.p.form = v.p.dir = null;
    if (v.after) { v.after = false; v.mode = "plan"; await v.look(cx); } else { v.mode = "running"; v.stopping = false; v.st = { running: null, nights: [], outcome: { state: "starting", at: Date.now() } }; }
  });
}
export function drawMany(v, t, body, foot, text) {
  const l = v.many, small = (x, c) => div().text_size(12).line_height(1.45).text_color(c ?? t.dim).child(x), link = (id, name, go) => tipped(div().id(id).flex_none().px(4).text_size(12.5).text_color(t.accent).cursor_pointer().on_click(go).child(name), id);
  const label = (x, el, note) => v_flex().flex_none().gap(5).child(small(x)).child(el).when(Boolean(note), (e) => e.child(small(note))), box = (el) => div().w_full().px(9).py(5).rounded(7).border(1).border_color(t.border).bg(t.background).text_size(13).child(el);
  body.child(text("One team works on these projects one after another, each on a separate copy and each with its own briefing. Your projects don't change until you say so."));
  if (!l) { body.child(waiting(t, "Looking at the projects…")); foot.push(btn(t, "nm-back", "Back", (_e, cx) => { cx.spawn(async (cx) => { await openCards(v, cx); }); }), null); return; }
  const run = going(v), five = l.find((x) => x.pr.five)?.pr.five;
  if (v.after) body.child(five ? text("They start by themselves at " + clock(five.resets + 5 * 60000) + ", 5 minutes after your 5-hour limit resets.") : text("Your 5-hour usage isn't known right now, so there's no reset to wait for. Send a message in a conversation first.", t.blocked));
  const prof = v.drawProfile(t, body, label);
  if (!v.after) body.child(label("Ends at", div().w(110).child(box(Input.new(v.until)))));
  if (prof) body.child(small("The projects share " + duration(prof.minutes) + " and the limits of this profile. When those are used up, the rest doesn't start and its list is kept."));
  body.child(small("In this order"));
  let nr = 0;
  l.forEach((x, i) => {
    const ok = can(x), on = ok && x.on, cmds = runs(x), move = (by) => (_e, cx) => { const j = i + by; [l[i], l[j]] = [l[j], l[i]]; cx.notify(); }, links = h_flex().flex_wrap().gap(8);
    if (on) links.child(link("nm-open-" + i, x.open ? "Less" : "Change", (_e, cx) => { x.open = !x.open; cx.notify(); }));
    if (ok && i > 0) links.child(link("nm-up-" + i, "Up", move(-1))); if (ok && i < l.length - 1) links.child(link("nm-down-" + i, "Down", move(1)));
    if (ok) links.child(link("nm-out-" + i, on ? "Leave out" : "Put back", (_e, cx) => { x.on = !x.on; cx.notify(); }));
    else if (!x.pr.bad) links.child(link("nm-list-" + i, "Open its list", (_e, cx) => { cx.spawn(async (cx) => { await openList(v, x.repo, cx); }); }));
    body.child(v_flex().id("nm-row" + i).flex_none().px(12).py(9).gap(4).rounded(8).border(1).border_color(t.border).when(!on, (e) => e.opacity(0.6))
      .child(div().text_size(13.5).font_semibold().text_color(t.foreground).child((on ? ++nr + ". " : "") + x.name))
      .child(x.pr.bad ? small(x.pr.bad, t.blocked) : !ok ? small(x.pr.list?.tasks ? "Its list isn't approved yet, so it isn't included." : "It has no list yet, so it isn't included.") : small(some(x.pr.list.tasks, "task") + ". May run: " + (cmds.join(", ") || "no tests, so it only writes documentation, research and tests") + ".", t.muted))
      .when(ok && x.pr.dirty, (e) => e.child(small("It has changes that aren't committed. The shift won't have them.", t.blocked)))
      .when(on && x.open, (e) => e.child(v_flex().gap(8).pt(4).children(x.commands.map((c, j) => h_flex().id("nm-c" + i + "-" + j).gap(9).items_center().h(22).cursor_pointer().on_click((_e, cx) => { c.on = !c.on; cx.notify(); }).child(div().w(16).flex_none().text_size(13).text_color(c.on ? t.accent : t.dim).child(c.on ? "☑" : "☐")).child(small(c.line + (c.fresh ? "  (new suggestion)" : ""), t.foreground))))
        .child(box(Input.new(x.more))).child(box(Input.new(x.off))).child(box(Input.new(x.notes)))))
      .child(links));
  });
  body.child(text("Always off: sending anything to GitHub, installing packages, deploying, and touching passwords. Leave the computer on, plugged in and awake."));
  foot.push(btn(t, "nm-back", "Back", (_e, cx) => { cx.spawn(async (cx) => { await openCards(v, cx); }); }), null);
  if (run.length && prof && (five || !v.after)) foot.push(btn(t, "nm-start", (v.after ? "Start after the reset" : "Start") + (run.length > 1 ? " (" + run.length + " projects)" : ""), (_e, cx) => start(v, cx), "primary"));
}
/** In the window of a running shift: which project this is, and what comes after it. */
export function drawNext(v, t, body, text) {
  const q = v.st?.queue; if (!q) return;
  const at = q.items.findIndex((x) => x.state === "running"), next = q.items.filter((x) => x.state === "next").map((x) => x.name);
  body.child(h_flex().id("nm-next").gap(10).items_center().px(12).py(8).rounded(8).border(1).border_color(t.border)
    .child(div().flex_1().min_w(0).text_size(13).line_height(1.45).text_color(t.foreground).child((at >= 0 ? "Project " + (at + 1) + " of " + q.items.length + ". " : "") + (!next.length ? "It's the last one." : q.cut ? "After this one it stops. " + next.join(", ") + (next.length === 1 ? " keeps its list." : " keep their lists.") : "Next: " + next.join(", ") + ".")))
    .when(next.length > 0 && !q.cut, (e) => e.child(btn(t, "nm-cut", "Stop after this one", (_e, cx) => { cx.spawn(async (cx) => { const r = await ask("queue-cut", { id: q.id }); if (r?.ok) q.cut = true; else v.msg = { bad: true, text: r?.why ?? "That didn't work." }; cx.notify(); }); }))));
  if (next.length && !q.cut) body.child(text("Stop ends this shift, and the projects after it don't start either.", t.dim));
}
/** All of them are through: one line on each, with its briefing or its list. */
export function drawRuns(v, t, body, foot, text, close) {
  const items = v.runs ?? [], ran = items.filter((x) => x.state === "done").length;
  body.child(text(ran === items.length ? (ran === 1 ? "The project is" : ran === 2 ? "Both projects are" : "All " + ran + " projects are") + " through. Each has its own briefing, where you choose what to keep." : ran ? some(ran, "project") + " of " + items.length + (ran === 1 ? " is" : " are") + " through. " + (items.length - ran === 1 ? "The other one didn't start, and its list is kept." : "The others didn't start, and their lists are kept.") : "None of the projects started. Their lists are kept."));
  items.forEach((x, i) => { const done = x.state === "done"; body.child(h_flex().id("nm-r" + i).flex_none().px(12).py(9).gap(10).items_center().rounded(8).border(1).border_color(t.border)
    .child(v_flex().flex_1().min_w(0).gap(3).child(div().text_size(13.5).font_semibold().text_color(t.foreground).child(x.name))
      .child(div().text_size(12).line_height(1.45).text_color(done ? t.muted : t.blocked).child(done ? some(x.done, "task") + " done" + (x.parked ? ", " + x.parked + " parked" : "") + ". It ended because " + x.why + "." : "Didn't start. " + (x.why ?? ""))))
    .child(done ? btn(t, "nm-brief-" + i, "Briefing", (_e, cx) => { v.msg = null; cx.spawn(async (cx) => { await v.brief(x.dir, cx); }); }) : btn(t, "nm-its-" + i, "Its list", (_e, cx) => { cx.spawn(async (cx) => { await openList(v, x.repo, cx); }); }))); });
  foot.push(null, btn(t, "ni-close", "Close", close));
}
