// What the buttons for a team do: those in Coordination (lib/coord.js), in the sidebar's menu (lib/rowmenu.js), and the same ones on the phone page
// (lib/phonemanage.js). bin/team.mjs does the work. Each gives { ok, why: in words for the person, out: what it answered }.
import { exec, hc } from "herdr";
import { S, setS, BIN, send, liveMembers, showItem } from "./common.js";

/** Runs `team <args>`: also with what it wrote, as { code, stdout, stderr }. */
export async function team(args, { timeout = 60000, cwd } = {}) {
  const r = await exec("node", [BIN() + "/team.mjs", ...args], { timeout, cwd }).catch((e) => ({ code: 1, stderr: String(e) }));
  let out = null; try { out = JSON.parse(r.stdout); } catch {}
  return { ...r, ok: r.code === 0, out, why: r.code === 0 ? null : String(r.stderr || r.stdout || "").trim().replace(/^team: (refused: )?/, "").slice(0, 200) };
}
const said = (words, r) => (r.ok ? r : { ...r, why: words + ": " + r.why }), no = (why) => ({ ok: false, why });
const membersOf = (id) => liveMembers().filter((m) => m.team === id);

export async function newTeam({ folder, name, goal }) {
  if (!folder) return no("Choose the folder the team works in first.");
  if (!name || !goal) return no("Give the team a name and a goal.");
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "team";
  return { ...said("Couldn't start the team", await team(["new", id, "--name", name, "--goal", goal, "--cwd", folder], { cwd: folder })), id };
}
/** model, effort: only when the person chose them; else Jev or the role decides. */
export async function startMember(id, { name, role, task, model, effort }) {
  const as = String(name ?? "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  if (!as || !task) return no("Give it a name and what it's responsible for.");
  return said("Couldn't start it", await team(["start", as, task, "--role", role || "implementer", "--team", id, ...(model ? ["--model", model] : []), ...(effort ? ["--effort", effort] : [])]));
}
/** who: a member, or nobody yet. */
export const addTask = (id, title, who) => team(["task", "add", title, ...(who ? ["--for", who] : []), "--team", id], { timeout: 120000 });
/** Members who ended come back into their own conversations. note: who didn't. */
export async function resumeTeam(id, names) {
  const r = said("Couldn't resume", await team(["resume", ...names, "--team", id], { timeout: 300000 })), left = r.out?.skipped ?? [];
  return { ...r, note: r.ok && left.length ? "Not resumed: " + left.map((s) => s.name + " (" + s.why + ")").join(", ") : null };
}
export const startLead = async (id) => said("Couldn't start the lead", await team(["relead", "--team", id]));
export async function pauseTeam(id) {
  const lead = membersOf(id).find((m) => m.role === "lead"); if (!lead) return no("This team has no lead at work.");
  return await send(lead.address, "Pause the team: ask every worker to stop after its current step and wait.");
}
/** Ends every session; resumeTeam brings them back. */
export async function stopTeam(id) { await Promise.all(membersOf(id).map((m) => hc(["kill", m.address]))); return { ok: true }; }
/** Ends one member; it can be resumed as well. */
export const stopMember = (id, name) => team(["stop", name, "--team", id]);
/** Stops its sessions; its files go to chatdeck-data/trash/teams. */
export async function deleteTeam(id) {
  const r = await team(["delete", "--team", id, "--force"]); if (!r.ok) return r;
  showItem({ kind: "team", id }); if (S("team", null) === id) setS("team", null); return r;
}
