// What the phone page does to teams and Night Shifts (specs/phone-page.md, Full control): each is the same function as the button at the computer has.
// bin/phonemanage.mjs checks what comes; lib/phonedo.js hands it over.
import { spaces } from "herdr";
import { listTeams } from "./common.js";
import { newTeam, startMember, addTask, resumeTeam, startLead, pauseTeam, stopTeam, stopMember, deleteTeam } from "./teamdo.js";
import { ask, commandsOf, startShift, sleeps, KEEPING } from "./nightkit.js";
import { pollNight } from "./night.js";
import { lookPower } from "./awake.js";
import { runTeamCommand } from "./cmds.js";
import { ALWAYS_OFF, profileLine } from "../bin/profiles.mjs";

const NO_PLACE = { ok: false, why: "That project isn't open in Chatdeck any more." };
const folderAt = (place) => spaces().find((s) => s.id === place && s.folder && !s.machine)?.folder ?? null;
/** What the form for a shift needs to know about a project. */
async function form({ place }) {
  const folder = folderAt(place); if (!folder) return NO_PLACE;
  const [pr] = await Promise.all([ask("project", { folder }), lookPower().catch(() => {})]); if (!pr) return { ok: false, why: "Couldn't look at this project." };
  const s = pr.settings ?? {};
  return { ok: true, name: pr.name, bad: pr.bad, dirty: pr.dirty, until: s.until ?? "7:00", off: (s.offLimits ?? []).join(", "), list: pr.list, resets: pr.five?.resets, commands: commandsOf(pr), profile: pr.profile, after: pr.resetProfile,
    profiles: (pr.profiles ?? []).map((p) => ({ id: p.id, name: p.name, line: profileLine(p) })), sleep: sleeps() || null, rules: ALWAYS_OFF };
}
const night = async (word, o, timeout) => { const r = await ask(word, o, timeout); pollNight(true).catch(() => {}); return r; };
/** Everything that can be asked for, by its name in bin/phonemanage.mjs. */
const MANAGE = {
  "team-new": ({ place, name, goal }) => { const folder = folderAt(place); return folder ? newTeam({ folder, name, goal }) : NO_PLACE; },
  "team-pause": ({ team }) => pauseTeam(team), "team-stop": ({ team }) => stopTeam(team), "team-delete": ({ team }) => deleteTeam(team), "team-lead": ({ team }) => startLead(team), "team-resume": ({ team, names }) => resumeTeam(team, names),
  "member-new": ({ team, ...x }) => startMember(team, x), "member-stop": ({ team, name }) => stopMember(team, name), "task-new": ({ team, title, who }) => addTask(team, title, who),
  "shift-form": form,
  "shift-start": async ({ place, ...o }) => { const folder = folderAt(place); if (!folder) return NO_PLACE; const r = await startShift({ ...o, folder }); pollNight(true).catch(() => {}); return r; },
  "shift-stop": () => night("stop"), "shift-now": ({ id }) => night("reset-now", { id }), "shift-cancel": ({ id }) => night("reset-cancel", { id }),
  "night-keep": ({ dir, tasks }) => night("keep", { dir, ...(tasks && { tasks }) }, KEEPING), "night-discard": ({ dir }) => night("discard", { dir }), "night-back": ({ dir }) => night("back", { dir }),
  command: ({ id, team, folder }) => runTeamCommand(id, team, folder),
};
export const manages = (x) => Object.hasOwn(MANAGE, x.do);
/** { ok, why: 'told', say: in words for the person }, and for the form what it needs. */
export async function manage(x) {
  if (x.team && x.do !== "command" && !(await listTeams()).some((t) => t.id === x.team)) return { ok: false, why: "gone" };
  const r = await MANAGE[x.do](x); if (!r?.ok) return { ok: false, why: r?.why ? "told" : "unsure", say: r?.why };
  return x.do === "shift-form" ? r : { ok: true, ...(r.note && { say: r.note }) };
}
