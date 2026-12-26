// The click-through setup (part "setup"): detects which system you're on and lets you correct it (the words of every later step follow that, bin/systems.mjs), checks what's
// installed, connects the keys and the status bar, says how to keep the computer awake for Night Shift, starts a first conversation.
// The changes are made by bin/setup.mjs, one per button. It opens by itself once, when something is missing; a row at the bottom of the
// sidebar stays until the steps are done or you press Finish ("setupLeft"). It is in the palette too.
import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { theme, props, closeOverlay, openOverlay, exec, run, spaces, pickFolder, checking, window as win } from "herdr";
import { BIN, S, setS, btn, mono } from "./common.js";
import { SYSTEMS, systemOf, installLine } from "../bin/systems.mjs";

let openId = null; // one at a time: opening it again replaces it
export const openSetup = () => { if (openId != null) closeOverlay(openId); openId = openOverlay({ mod: "chatdeck", props: { part: "setup" }, kind: "popup", at: "top", offset: 40, width: 540, height: 460 }); };
const ask = async (args) => { try { return JSON.parse((await exec("node", [BIN() + "/setup.mjs", ...args], { timeout: 60000 })).stdout); } catch { return null; } };

// What still needs doing, from setup.mjs status (null: node didn't run).
export const STEPS = ["os", "check", "connect", "awake", "start"];
const oldNode = (s) => Boolean(s?.node) && parseInt(s.node, 10) < 18;
const keysOpen = (s) => Boolean(s?.keys?.error || s?.keys?.missing?.length);
export const need = {
  os: () => false,
  check: (s) => !s || !s.claude || oldNode(s),
  connect: (s) => Boolean(s && (keysOpen(s) || s.bar !== "on")),
  awake: () => false, // only for Night Shift, so it is never "still open"
  start: () => false,
};
const after = (sec) => { const m = Math.round(sec / 60); return m < 1 ? "after " + sec + " seconds" : m < 120 ? "after " + m + (m === 1 ? " minute" : " minutes") : "after " + Math.round(m / 60) + " hours"; };
/** What Windows is set to while plugged in, as rows [good, name, words]. Only what it told. */
export const powerRows = (p) => [["sleep", "Sleep"], ["hibernate", "Hibernate"]].filter(([k]) => p?.[k] != null && (k === "sleep" || p[k] > 0)).map(([k, name]) => [p[k] === 0, name, p[k] === 0 ? "Never, while plugged in." : (k === "sleep" ? "Goes to sleep " : "Hibernates ") + after(p[k]) + ", and a shift stops with it. Set it to Never."])
  .concat(p?.screen == null ? [] : [[p.screen > 0, "Screen", p.screen > 0 ? "Turns off " + after(p.screen) + "." : "Never turns off. Set it to 5 or 10 minutes."]]);
// Once per computer, and only when a step is open. Seen is written first, so closing it is an answer.
export async function offerSetup() {
  if (checking() || S("setupSeen", false)) return;
  const s = await ask(["status"]);
  if (S("setupSeen", false)) return;
  setS("setupSeen", true);
  const left = STEPS.some((k) => need[k](s));
  setS("setupLeft", left);
  if (left) openSetup();
}

export class Setup extends View {
  init(_p, cx) {
    this.p = props() ?? {};
    this.at = 0; this.os = null; this.pick = false; this.st = undefined; this.busy = true; this.msg = null;
    if (!checking()) setS("setupSeen", true);
    cx?.spawn(async (cx) => { await this.check(); cx.notify(); });
  }
  async check() { this.busy = true; this.st = await ask(["status"]); this.busy = false; if (!STEPS.some((k) => need[k](this.st))) setS("setupLeft", false); }
  // One change, then a fresh look at what's there, so what the step says is always what's in the files.
  act(args, cx) {
    if (this.busy) return;
    this.busy = true; this.msg = null; cx.notify();
    cx.spawn(async (cx) => {
      const r = await ask(args);
      await this.check();
      this.msg = !r ? "That didn't work. Nothing was changed." : r.ok ? (r.backup ? "Done. Your old file is kept in " + r.backup.replace(/\\/g, "/").split("/").slice(-4).join("/") + "." : "Done.") : "Not done: " + r.error + ".";
      cx.notify();
    });
  }
  // The computer Chatdeck runs on, and the system the words are for: that one, unless another was picked in the first step (for this opening only).
  here() { return systemOf(this.st?.system ?? win()?.platform); }
  system() { return SYSTEMS[this.os] ? this.os : this.here(); }
  go(n, cx) { this.at = Math.max(0, Math.min(STEPS.length - 1, n)); this.msg = null; cx.notify(); }
  begin(cx) {
    cx.spawn(async (cx) => {
      if (!spaces().length) {
        const folder = await pickFolder({ prompt: "Choose a project folder" }).catch(() => null);
        if (!folder) return;
        await run("space.new", { folder });
        await cx.sleep(300);
      }
      const sp = spaces().find((s) => s.active) ?? spaces()[0];
      setS("setupLeft", false);
      await run("tab.new", { ...(sp ? { space: sp.id } : {}), argv: ["claude"], focus: true });
      closeOverlay(this.p.overlay);
    });
  }
  render() {
    const t = theme(), s = this.st, step = STEPS[this.at], os = this.system(), sys = SYSTEMS[os], here = this.here() === os;
    const text = (x) => div().text_size(13).line_height(1.5).text_color(t.muted).child(x);
    const row = (ok, name, note, optional) => h_flex().gap(10).items_center().min_h(26)
      .child(div().w(16).flex_none().text_size(13).text_color(ok ? t.done : optional ? t.dim : t.blocked).child(ok ? "✓" : optional ? "–" : "✕"))
      .child(div().w(110).flex_none().text_size(13).text_color(t.foreground).child(name)).child(div().flex_1().min_w(0).text_size(12.5).line_height(1.4).text_color(t.dim).child(note));
    const code = (x) => div().w_full().min_w(0).px(10).py(8).rounded(7).border(1).border_color(t.border).font_family(mono).text_size(12).text_color(t.foreground).child(x);
    // A command to paste, with its Copy button, or the page to get it from.
    const get = (id, what, page) => { const line = installLine(os, what, this.st?.pm); return !line ? text("Get it from " + page + ".") : v_flex().gap(6).child(text("Paste this in " + sys.where + ":")).child(h_flex().gap(8).items_center().child(div().flex_1().min_w(0).child(code(line))).child(btn(t, id, this.copied === id ? "Copied" : "Copy", (_e, cx) => { cx.write_to_clipboard(line); this.copied = id; cx.notify(); }))); };
    const body = v_flex().id("su-body").flex_1().min_h(0).overflow_y_scroll().px(18).py(14).gap(10);
    let title = "", action = null;
    if (step === "os") {
      const card = (id, mark, note, click) => { const x = SYSTEMS[id]; return h_flex().id("su-os-" + id).px(12).py(10).gap(10).items_center().rounded(8).border(1).border_color(id === os ? t.accent : t.border)
        .when(Boolean(click), (e) => e.cursor_pointer().hover((h) => h.bg(t.hover)).on_click(click))
        .child(div().w(16).flex_none().text_size(13).text_color(id === os ? t.accent : t.dim).child(mark))
        .child(v_flex().flex_1().min_w(0).gap(2).child(div().text_size(13.5).font_semibold().text_color(t.foreground).child(x.name)).child(div().text_size(12).text_color(t.dim).child(note))); };
      if (this.pick) {
        title = "Choose your system";
        for (const id of Object.keys(SYSTEMS)) body.child(card(id, id === os ? "●" : "○", id === this.here() ? "Detected on this computer" : SYSTEMS[id].about, (_e, cx) => { this.os = id; this.pick = false; cx.notify(); }));
      } else {
        title = "Setting up for " + sys.name;
        body.child(card(os, "✓", here ? "Detected on this computer" : "Your choice")).child(text("The next steps are written for " + sys.name + ". Is that right?"));
        if (!here) body.child(text("Chatdeck itself is running on " + SYSTEMS[this.here()].name + ", so the buttons in the next steps change this computer."));
        body.child(h_flex().child(btn(t, "su-os-change", "Choose another system", (_e, cx) => { this.pick = true; cx.notify(); })));
      }
    } else if (step === "check") {
      title = "Check what's installed";
      if (this.busy) body.child(text("Checking…"));
      else if (!s) { body.child(row(false, "Node.js", "Not found. Install it, then close Herdr and open it again.")).child(get("su-copy-node", "node", "nodejs.org")); }
      else {
        body.child(row(!oldNode(s), "Node.js", oldNode(s) ? s.node + " is too old. Chatdeck needs 18 or newer." : s.node)).when(oldNode(s), (e) => e.child(get("su-copy-node", "node", "nodejs.org")))
          .child(row(Boolean(s.claude), "Claude Code", s.claude ? String(s.claude) : "Not found. Install it, then close Herdr and open it again.")).when(!s.claude, (e) => e.child(get("su-copy-claude", "claude", "code.claude.com")))
          .child(row(Boolean(s.git), "Git", s.git ? String(s.git) : "Not found. Updates, Night Shift and teams need it.", true)).when(!s.git, (e) => e.child(get("su-copy-git", "git", "git-scm.com")))
          .child(row(Boolean(s.team), "Team command", s.team ? "Ready" : "Not on your PATH. Only Coordination needs it.", true));
      }
      if (!this.busy && need.check(s)) action = btn(t, "su-again", "Check again", (_e, cx) => { this.busy = true; cx.notify(); cx.spawn(async (cx) => { await this.check(); cx.notify(); }); });
    } else if (step === "connect") {
      title = "Connect Chatdeck";
      const keys = s?.keys ?? {}, bar = s?.bar, some = keysOpen(s) && !keys.error || bar === "none";
      body.child(row(Boolean(s) && !keysOpen(s), "Keys", keys.error ? "The file keys.json " + keys.error + "." : keysOpen(s) || !s ? "Not added yet." : keys.other?.length ? "Added. You use " + keys.other.join(", ") + " for something else, so that stays as it is." : "Added."))
        .child(text("Ctrl+Shift+K searches your chats, Ctrl+Shift+B hides the sidebar, and " + sys.alt + "+1, 2 and 3 switch between Chat, Split and Terminal. They work only in Chatdeck."))
        .child(row(bar === "on", "Status bar", bar === "on" ? "Connected. It fills in after an agent's first reply. Conversations already open need a restart." : bar === "error" ? "Claude Code's settings file " + s.error + "." : bar === "other" ? "You already have a status line in Claude Code." : "Not connected yet."))
        .child(text("The bar at the bottom shows the model, how full the conversation is, and your usage limits."));
      if (bar === "other") body.child(text("Yours stays unless you replace it:")).child(code(s.command)).child(h_flex().child(btn(t, "su-replace", "Replace it", (_e, cx) => this.act(["bar", "--replace"], cx))));
      if (some) { body.child(text("Connect changes one settings file for each, and keeps a copy of the old one.")); action = btn(t, "su-connect", bar === "none" && keysOpen(s) ? "Connect both" : "Connect", (_e, cx) => this.act(["connect"], cx), "primary"); }
    } else if (step === "awake") {
      title = "Keep the computer awake for Night Shift";
      body.child(text("A Night Shift stops when the computer sleeps. The screen may turn off: the shift goes on, and nothing burns into the screen."));
      const rows = here ? powerRows(s?.power) : [], can = here && (!sys.open.gnome || s?.gnome);
      for (const [ok, name, note] of rows) body.child(row(ok, name, note));
      for (const x of sys.awake) body.child(text(x));
      body.child(text("On a laptop, keep the lid open and the charger in. Turn the screen off by waiting, not with the power button: that can put the computer to sleep."))
        .child(text("In a virtual machine, set this on the computer that runs it as well. If that one sleeps, the shift stops too."));
      if (rows.length && !this.busy) body.child(h_flex().child(btn(t, "su-power-again", "Check again", (_e, cx) => { this.busy = true; cx.notify(); cx.spawn(async (cx) => { await this.check(); cx.notify(); }); })));
      if (can && (!rows.length || rows.some((r) => !r[0]))) action = btn(t, "su-power", sys.open.label, () => { exec(...sys.open.run).catch(() => {}); }, "primary");
      body.child(text("You only need this if you use Night Shift."));
    } else {
      title = "Start your first conversation";
      const open = STEPS.filter((k) => need[k](s));
      if (open.length) body.child(text("Still open: " + open.map((k) => ({ check: "something to install", connect: "the keys or the status bar" })[k]).join(", ") + ". You can come back to this: press " + sys.palette + " and type \"set up\"."));
      body.child(text(spaces().length ? "This starts Claude Code in the space you're in." : "Pick a project folder. It becomes a space in the sidebar, and Claude Code starts in it."))
        .child(text("If the chat stays empty, choose Terminal at the top right: Claude Code may be asking whether you trust the folder."))
        .child(text("Every code block has a Copy button. Right-click a conversation to hide or archive it."));
      action = btn(t, "su-start", "Start a conversation", (_e, cx) => this.begin(cx), "primary");
    }
    if (this.busy && step !== "check") body.child(text("Working…"));
    if (this.msg) body.child(text(this.msg));
    const last = this.at === STEPS.length - 1;
    const forward = !this.busy && !action;
    return v_flex().id("setup").size_full().bg(t.popover ?? t.surface)
      .child(v_flex().flex_none().px(18).pt(16).pb(12).gap(4).border_b(1).border_color(t.border)
        .child(div().text_size(12).text_color(t.dim).child("Set up Chatdeck · step " + (this.at + 1) + " of " + STEPS.length))
        .child(div().text_size(15).font_semibold().text_color(t.foreground).child(title)))
      .child(body)
      .child(h_flex().flex_none().px(14).py(10).gap(8).items_center().border_t(1).border_color(t.border)
        .when(this.at > 0, (e) => e.child(btn(t, "su-back", "Back", (_e, cx) => this.go(this.at - 1, cx))))
        .child(div().flex_1())
        .child(btn(t, "su-close", last ? "Finish" : "Close", () => { if (last) setS("setupLeft", false); closeOverlay(this.p.overlay); }))
        .when(!last, (e) => e.child(btn(t, "su-next", action ? "Skip" : step === "os" && !this.pick ? "Yes, continue" : "Next", (_e, cx) => this.go(this.at + 1, cx), forward ? "primary" : "plain")))
        .when(Boolean(action) && !this.busy, (e) => e.child(action)));
  }
}
