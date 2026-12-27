// What Chatdeck tells the phone page (specs/phone-page.md): how many conversations of each space and team are in which state. Names and numbers only:
// a conversation's title never gets into the file. It counts what the sidebar shows, so something hidden stays out until it needs the person.
import { spaces } from "herdr";
import * as fs from "fs/promises";
import { DATA, readJson, convos, hiddenNow, listTeams, openAsks, liveMembers } from "./common.js";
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
/** Writes it for bin/phonedata.mjs, only while the page has a PIN and is on. */
export async function tellPhone() {
  const lock = await readJson(DATA() + "/phone/lock.json"); if (!lock?.hash || lock.off) return;
  const teams = await listTeams(), away = hiddenNow(); for (const tm of teams) if (away?.teams?.[tm.id]) tm.asks = await openAsks(tm.id);
  await fs.writeFile(DATA() + "/phone/now.json", JSON.stringify(countUp({ spaces: spaces().map((s) => ({ id: s.id, name: s.name })), live: convos(), teams, members: liveMembers(), hidden: away, now: Date.now() })));
}
