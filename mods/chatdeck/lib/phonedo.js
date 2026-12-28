// Does what the phone page asks for (specs/phone-page.md, Full control). Its program (bin/phonesend.mjs) checks a message and puts it in the folder
// phone/do; here it goes the way one typed in Chatdeck goes: sent now, or kept until the agent's turn ends.
import * as fs from "fs/promises";
import { S, DATA, readJson, sendOrQueue, statusOf } from "./common.js";
import { allows, levelOf, RULES } from "../bin/phonerules.mjs";

/** What still waits to be sent, for the page: { address: { sending, queue: [{ text, failed }] } }. PURE. */
export function waitingNow(sending, queue) {
  const out = {}, at = (a) => (out[a] ??= { sending: null, queue: [] });
  for (const [a, x] of Object.entries(sending)) if (x?.text) at(a).sending = x.text;
  for (const [a, q] of Object.entries(queue)) if (q?.length) at(a).queue = q.map((x) => ({ text: x.text, failed: x.failed ?? null }));
  return out;
}
function take(x, level) {
  if (!allows(level, "full")) return { ok: false, why: "off" };
  if (typeof x.text !== "string" || !statusOf(x.addr)) return { ok: false, why: "gone" };
  sendOrQueue(x.addr, x.text); return { ok: true };
}
let busy = false, told = null;
/** Every second, while the page is on and may do everything. */
export async function doForPhone() {
  if (busy || !S("phoneOn", false)) return;
  busy = true;
  try {
    const at = DATA() + "/phone/", level = levelOf((await readJson(at + "may.json"))?.level); if (!allows(level, "full")) { if (told !== "") { told = ""; try { await fs.unlink(at + "waiting.json"); } catch {} } return; }
    const tell = async () => { const now = JSON.stringify(waitingNow(S("sending", {}), S("queue", {}))); if (now !== told) { await fs.writeFile(at + "waiting.json", now); told = now; } };
    let names = []; try { names = await fs.readdir(at + "do"); } catch {}
    for (const n of names.filter((n) => n.endsWith(".json"))) {
      const x = await readJson(at + "do/" + n); if (!x) continue;
      try { await fs.unlink(at + "do/" + n); } catch { continue; } // the page's program took it back, or another window has it
      if (!(Date.now() - x.at < RULES.handOver)) continue; // nobody waits for it any more
      const r = take(x, level); await tell(); await fs.writeFile(at + "do/done/" + n, JSON.stringify(r));
    }
    await tell();
  } finally { busy = false; }
}
