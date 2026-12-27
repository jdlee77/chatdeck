// Where the phone page's data comes from (specs/phone-page.md): Chatdeck's own records. It only reads, and it picks nothing: what may be shown is
// bin/phoneview.mjs.
import { join, basename } from 'node:path'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { events, standing, outcomeFile, docOf } from './nightstate.mjs'
import { dataHome, readJson } from './store.mjs'
import { shiftNow, viewOf } from './nightview.mjs'
import { shiftFolders, reviewOf, toShow, SHOWN } from './nightmorning.mjs'

const home = (env) => join(dataHome(env), 'phone')
export const lockFile = (env = process.env) => join(home(env), 'lock.json')
/** Whose page it is and where: { name, owner, port }. */
export const shareFile = (env = process.env) => join(home(env), 'share.json')
/** The page while it runs, written every few seconds: { pid, up, said, beat }, or why it stopped: { why, said, beat }. */
export const runFile = (env = process.env) => join(home(env), 'run.json')
export const padFile = (env = process.env) => join(home(env), 'pad.json')
/** Written by lib/phonenow.js. */
export const nowFile = (env = process.env) => join(home(env), 'now.json')
const RECENT = 12 * 3600e3, ASK_GIT = 60000
const idOf = (dir) => createHash('sha256').update(dir).digest('hex').slice(0, 16)

export function phoneData(env = process.env, clock = Date.now) {
  let now = null, list = null, listed = 0, places = new Map()
  // The one that runs, else one that ended lately, else a start that failed lately.
  function shift() {
    const on = shiftNow(env); if (on) return on
    const t = clock(), late = (at) => at && t - at < RECENT, s = shiftFolders(env)[0], end = s && Date.parse(standing(events(s.dir)).ended?.at), o = readJson(outcomeFile(env))
    if (['refused', 'failed'].includes(o?.state) && late(o.at) && !(end > o.at)) return { phase: 'refused' }
    return (late(end) && viewOf(s.dir, env)) || { phase: 'none' }
  }
  // Where a night stands is asked from git, so not at every look. Only the newest are asked about.
  function nights() {
    if (list && clock() - listed < ASK_GIT) return list
    const out = [], at = new Map()
    for (const s of shiftFolders(env)) {
      if (out.length >= SHOWN) break
      let review; try { review = reviewOf(s) } catch { continue } if (!toShow({ review })) continue
      const tasks = standing(events(s.dir)).tasks, n = (st) => tasks.filter((x) => x.state === st).length, id = idOf(s.dir)
      out.push({ id, project: basename(s.repo), name: s.night.name, done: n('done'), parked: n('parked'), state: review.state }); at.set(id, s)
    }
    list = out; places = at; listed = clock(); return list
  }
  return {
    data() { now = readJson(nowFile(env)) || now; return { now, shift: shift(), nights: nights() } }, // half a file: the last whole one
    /** Only one that is in the list. */
    briefing(id) { nights(); const s = places.get(id); if (!s) return null; let text = null; try { text = readFileSync(docOf(s, 'briefing'), 'utf8') } catch {} return { id, text } },
  }
}
