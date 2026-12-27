// What the pages of the Night Shift window, Night View and the sidebar share. The pages (nightlists.js, nightmany.js, nightprofiles.js, nightreset.js)
// don't know each other: they go through the window (lib/night.js), which is given to them as v and has a way to each: v.cards, v.list_, v.several, v.form, v.brief.
import { h_flex } from "gpui-base";
import { closeOverlay, openOverlay } from "herdr";
import { S, askWord } from "./common.js";
import { btn } from "./nighttips.js";
import { openAwake, sleepWarning } from "./awake.js";

export const ask = askWord("nightdesk.mjs", 60000);
/** The message under the page when something was refused or didn't work. */
export const oops = (r, words = "That didn't work.") => ({ bad: true, text: r?.why ?? words });
let openId = null;
export const openNight = (o = {}) => { if (openId != null) { try { closeOverlay(openId); } catch {} } openId = openOverlay({ mod: "chatdeck", props: { part: "night", ...o }, kind: "dialog", modal: true, width: 640, height: 640 }); };
// Night View (lib/nightview.js) covers the whole window; Esc closes it.
let viewId = null;
export const openNightView = () => { for (const id of [openId, viewId]) if (id != null) { try { closeOverlay(id); } catch {} } openId = null; viewId = openOverlay({ mod: "chatdeck", props: { part: "nightview" }, kind: "dialog", modal: true, frame: "none", width: 1, height: 1 }); };

/** The commands to tick on a form, from what nightdesk.mjs says about the project: the ones chosen before, and new suggestions. */
export const commandsOf = (pr) => { const s = pr?.settings ?? {}; return [...new Set([...(s.commands ?? []), ...(pr?.suggested ?? [])])].map((line) => { const fresh = Boolean(pr?.fresh?.includes(line)); return { line, fresh, on: !s.commands || s.commands.includes(line) || fresh }; }); };
/** The ticked ones, and the one typed in the field under them. */
export const chosen = (commands, more) => { const extra = more.value().trim(); return [...commands.filter((c) => c.on).map((c) => c.line), ...(extra ? [extra] : [])]; };

// Whether this computer stays awake for a shift: at the top of a start form when it wouldn't, else in the lines under it.
const awakeBtn = (t) => h_flex().child(btn(t, "ni-awake", "Keep the computer awake…", () => openAwake()));
const sleeps = () => sleepWarning(S("power", null)?.power);
export function drawSleep(t, body, text) { if (sleeps()) body.child(text(sleeps(), t.blocked)).child(awakeBtn(t)); }
/** Under every start form: what a team can never do. */
export function drawRules(t, body, text) {
  body.child(text("Always off: sending anything to GitHub, installing packages, deploying, and touching passwords. Leave the computer on, plugged in and awake."));
  if (!sleeps()) body.child(awakeBtn(t));
}
