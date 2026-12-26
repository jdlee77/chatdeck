// The click-through setup (part "setup"): checks what's installed, adds the keys, connects the status bar, says how to keep the computer awake for
// Night Shift, starts a first conversation.
// The changes are made by bin/setup.mjs, one per button. It opens by itself once, when something is missing; a row at the bottom of the
// sidebar stays until the steps are done or you press Finish ("setupLeft"). It is in the palette too.
import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { theme, props, closeOverlay, openOverlay, exec, run, spaces, pickFolder, checking } from "herdr";
import { BIN, S, setS, btn, mono } from "./common.js";

let openId = null; // one at a time: opening it again replaces it
export const openSetup = () => { if (openId != null) closeOverlay(openId); openId = openOverlay({ mod: "chatdeck", props: { part: "setup" }, kind: "popup", at: "top", offset: 40, width: 540, height: 460 }); };
const ask = async (args) => { try { return JSON.parse((await exec("node", [BIN() + "/setup.mjs", ...args], { timeout: 60000 })).stdout); } catch { return null; } };

// What still needs doing, from setup.mjs status (null: node didn't run).
export const STEPS = ["check", "keys", "bar", "awake", "start"];
export const need = {
  check: (s) => !s || !s.claude,
  keys: (s) => Boolean(s && (s.keys?.error || s.keys?.missing?.length)),
  bar: (s) => Boolean(s && s.bar !== "on"),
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
    this.at = 0; this.st = undefined; this.busy = true; this.msg = null;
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
    const t = theme(), s = this.st, step = STEPS[this.at];
    const text = (x) => div().text_size(13).line_height(1.5).text_color(t.muted).child(x);
    const row = (ok, name, note, optional) => h_flex().gap(10).items_center().min_h(26)
      .child(div().w(16).flex_none().text_size(13).text_color(ok ? t.done : optional ? t.dim : t.blocked).child(ok ? "✓" : optional ? "–" : "✕"))
      .child(div().w(110).flex_none().text_size(13).text_color(t.foreground).child(name)).child(div().flex_1().min_w(0).text_size(12.5).line_height(1.4).text_color(t.dim).child(note));
    const code = (x) => div().w_full().min_w(0).px(10).py(8).rounded(7).border(1).border_color(t.border).font_family(mono).text_size(12).text_color(t.foreground).child(x);
    const body = v_flex().id("su-body").flex_1().min_h(0).overflow_y_scroll().px(18).py(14).gap(10);
    let title = "", action = null;
    if (step === "check") {
      title = "Check what's installed";
      if (this.busy) body.child(text("Checking…"));
      else if (!s) body.child(row(false, "Node.js", "Not found. Install it from nodejs.org, then close Herdr and open it again."));
      else body.child(row(true, "Node.js", s.node))
        .child(row(Boolean(s.claude), "Claude Code", s.claude ? String(s.claude) : "Not found. Install it from code.claude.com, then close Herdr and open it again."))
        .child(row(Boolean(s.git), "Git", s.git ? String(s.git) : "Not found. You can go on without it; it's needed for updates and for teams that work in parallel.", true))
        .child(row(Boolean(s.team), "Team command", s.team ? "Ready" : "Not on your PATH. Only Coordination needs it.", true));
      if (!this.busy && need.check(s)) action = btn(t, "su-again", "Check again", (_e, cx) => { this.busy = true; cx.notify(); cx.spawn(async (cx) => { await this.check(); cx.notify(); }); });
    } else if (step === "keys") {
      title = "Add the keys";
      body.child(text("Ctrl+Shift+K searches your chats, Ctrl+Shift+B hides the sidebar, and Ctrl+Alt+1, 2 and 3 switch between Chat, Split and Terminal. They work only in Chatdeck."));
      if (s?.keys?.error) body.child(row(false, "keys.json", "This file " + s.keys.error + "."));
      else if (!need.keys(s)) body.child(row(true, "Added", s?.keys?.other?.length ? "You use " + s.keys.other.join(", ") + " for something else, so that stays as it is." : ""));
      else action = btn(t, "su-keys", "Add keys", (_e, cx) => this.act(["keys"], cx), "primary");
    } else if (step === "bar") {
      title = "Connect the status bar";
      body.child(text("The bar at the bottom shows the model, how full the conversation is, and your usage limits. Claude Code sends them once this is connected."));
      if (s?.bar === "on") body.child(row(true, "Connected", "It fills in after an agent's first reply. Conversations already open need a restart."));
      else if (s?.bar === "error") body.child(row(false, "settings.json", "Claude Code's settings file " + s.error + "."));
      else if (s?.bar === "other") { body.child(text("You already have a status line in Claude Code. Connecting replaces it:")).child(code(s.command)); action = btn(t, "su-replace", "Replace it", (_e, cx) => this.act(["bar", "--replace"], cx)); }
      else action = btn(t, "su-bar", "Connect", (_e, cx) => this.act(["bar"], cx), "primary");
    } else if (step === "awake") {
      title = "Keep the computer awake for Night Shift";
      body.child(text("A Night Shift stops when the computer sleeps. The screen may turn off: the shift goes on, and nothing burns into the screen."));
      const rows = powerRows(s?.power), mac = s?.system === "darwin", win = s?.system === "win32";
      for (const [ok, name, note] of rows) body.child(row(ok, name, note));
      if (win) {
        body.child(text("In Windows, open Settings > System > Power & battery (or Power), then the screen and sleep times. For plugged in, set the screen to 5 or 10 minutes, and sleep and hibernate to Never."))
          .child(text("On a laptop, keep the lid open and the charger in. Turn the screen off by waiting, not with the power button: that can put the computer to sleep."));
        if (!this.busy) body.child(h_flex().child(btn(t, "su-power-again", "Check again", (_e, cx) => { this.busy = true; cx.notify(); cx.spawn(async (cx) => { await this.check(); cx.notify(); }); })));
        if (!rows.length || rows.some((r) => !r[0])) action = btn(t, "su-power", "Open Windows settings", () => { exec("explorer", ["ms-settings:powersleep"]).catch(() => {}); }, "primary");
      } else body.child(text(mac ? "On a Mac, open System Settings. Under Lock Screen, let the display turn off after 5 or 10 minutes. Under Energy (or Battery > Options), turn on preventing automatic sleep when the display is off. Keep a laptop open and plugged in." : "In your system's power settings, let the screen turn off after 5 or 10 minutes and turn automatic suspend off while plugged in. Keep a laptop open."));
      body.child(text("You only need this if you use Night Shift."));
    } else {
      title = "Start your first conversation";
      const open = STEPS.filter((k) => need[k](s));
      if (open.length) body.child(text("Still open: " + open.map((k) => ({ check: "something to install", keys: "the keys", bar: "the status bar" })[k]).join(", ") + ". You can come back to this: press Ctrl+Shift+P and type \"set up\"."));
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
        .when(!last, (e) => e.child(btn(t, "su-next", action ? "Skip" : "Next", (_e, cx) => this.go(this.at + 1, cx), forward ? "primary" : "plain")))
        .when(Boolean(action) && !this.busy, (e) => e.child(action)));
  }
}
