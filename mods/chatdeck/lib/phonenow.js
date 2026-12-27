// What Chatdeck tells the phone page (specs/phone-page.md): how many conversations of each space and team are in which state. Names and numbers only:
// a conversation's title never gets into the file. It counts what the sidebar shows, so something hidden stays out until it needs the person.
import { spaces, home } from "herdr";
import * as fs from "fs/promises";
import { S, setS, BIN, DATA, runNode, readJson, convos, hiddenNow, listTeams, openAsks, liveMembers } from "./common.js";
import { visibility } from "./hiding.js";
import { STATUSES } from "../bin/looks.mjs";

const known = (st) => (STATUSES.includes(st) ? st : st === "error" ? "blocked" : "idle");
const tally = (list) => { const c = Object.fromEntries(STATUSES.map((s) => [s, 0])); for (const x of list) c[known(x.status)]++; return c; };
/** { at, spaces: [{ name, counts }], teams: [{ name, counts }] }. Only teams with someone at work are there. PURE. */
export function countUp({ spaces, live, teams, members, hidden, now }) {
  const own = teams.filter((tm) => !tm.system && !tm.id.startsWith("selftest-")), vis = visibility(hidden, { spaces, live, teams: own, members });
  return { at: now, spaces: spaces.filter((s) => vis.space(s.id)).map((s) => ({ name: s.name, counts: tally(live.filter((c) => c.space === s.id && vis.convo(c))) })),
    teams: own.filter((tm) => vis.team(tm) && members.some((m) => m.team === tm.id)).map((tm) => ({ name: tm.name, counts: tally(members.filter((m) => m.team === tm.id)) })) };
}
let tried = 0;
/** While the page is on: writes the counts for bin/phonedata.mjs, and starts the page's program when it isn't running. That one stops by itself
 *  when the counts stop coming, so it never outlives Chatdeck. now: don't wait before trying again. */
export async function tellPhone(now = false) {
  const at = DATA() + "/phone/", lock = await readJson(at + "lock.json"), on = Boolean(lock?.hash && !lock.off && (await readJson(at + "share.json"))?.owner);
  if (S("phoneOn", false) !== on) setS("phoneOn", on);
  if (!on) return;
  const teams = await listTeams(), away = hiddenNow(); for (const tm of teams) if (away?.teams?.[tm.id]) tm.asks = await openAsks(tm.id);
  await fs.writeFile(at + "now.json", JSON.stringify(countUp({ spaces: spaces().map((s) => ({ id: s.id, name: s.name })), live: convos(), teams, members: liveMembers(), hidden: away, now: Date.now() })));
  const run = await readJson(at + "run.json"); if (run?.pid && Date.now() - run.beat < 20000) return;
  if (!now && Date.now() - tried < 60000) return;
  tried = Date.now(); await runNode("chatdeck-phone", [BIN() + "/phonerun.mjs"], home());
}
