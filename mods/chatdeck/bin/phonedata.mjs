// Where the phone page's data comes from (specs/phone-page.md): Chatdeck's own records. It only reads, and it picks nothing: what may be shown is
// bin/phoneview.mjs.
import { join, basename } from 'node:path'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { events, lines, standing, outcomeFile, docOf, tally } from './nightstate.mjs'
import { dataHome, readJson } from './store.mjs'
import { shiftNow, viewOf } from './nightview.mjs'
import { readTranscript } from './transcript.mjs'
import { isBetween } from './teammap.mjs'
import { levelOf } from './phonerules.mjs'
import { asShaped } from './qshape.mjs'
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
/** What the phone may do: { level }, chosen in the window. */
export const mayFile = (env = process.env) => join(home(env), 'may.json')
/** Written by lib/phonenow.js while reading is allowed: { team: { member: the file with its conversation } }. It never leaves the computer. */
export const talkFile = (env = process.env) => join(home(env), 'talk.json')
/** What was answered from the phone, one line each, written by bin/phoneanswer.mjs before it is sent: { t, team, id, q, answer }, and { t, failed } when it may not have arrived. */
export const answeredFile = (env = process.env) => join(home(env), 'answered.jsonl')
/** The newest of them. */
export function answeredLately(env = process.env, n = 5) { const all = lines(answeredFile(env)), bad = new Set(all.filter((x) => x.failed).map((x) => x.t)); return all.filter((x) => x.id).slice(-n).reverse().map((x) => ({ ...x, failed: bad.has(x.t) })) }
const TURNS = '20', MESSAGES = 60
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
      const id = idOf(s.dir)
      out.push({ id, project: basename(s.repo), name: s.night.name, ...tally(standing(events(s.dir))), state: review.state }); at.set(id, s)
    }
    list = out; places = at; listed = clock(); return list
  }
  const own = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : null)
  /** Members of a team that is on the page now, or null. */
  const inTeam = (id, ...who) => { const x = (readJson(nowFile(env)) || now)?.teams?.find((y) => y.id === id); return x && who.every((w) => x.members?.some((m) => m.name === w)) ? x : null }
  return {
    may: () => levelOf(readJson(mayFile(env))?.level),
    /** A member's conversation, as the chat in Chatdeck reads it and with the same cache. have: the size of the log the asker has seen. */
    talk(id, who, have) {
      const x = inTeam(id, who), file = x && own(own(readJson(talkFile(env)), id), who); if (!file) return null
      return { talk: !existsSync(file) ? { size: 0, items: [] } : JSON.parse(readTranscript([file, '--turns', TURNS, '--cache', join(dataHome(env), 'cache'), ...(have ? ['--have', String(have)] : [])])), who: x.members.find((m) => m.name === who), names: x.members.map((m) => m.name) }
    },
    /** What two members wrote to each other. */
    between(id, a, b, have) {
      if (!inTeam(id, a, b)) return null
      const file = join(dataHome(env), 'teams', id, 'log.jsonl'); let size = 0; try { size = statSync(file).size } catch {} if (have && have === size) return { same: true }
      const all = lines(file).filter((e) => isBetween(e) && ((e.from === a && e.to === b) || (e.from === b && e.to === a))); return { size, earlier: all.length > MESSAGES, items: all.slice(-MESSAGES) }
    },
    /** A question as it is now, while it is open and its team is on the page: { team: its name, q }, or null. */
    asked(id, qid) { const x = inTeam(id), q = x && readJson(join(dataHome(env), 'teams', id, 'questions.json'), []).find((y) => y.id === qid && y.status === 'open'); return q ? { team: x.name, q: asShaped(q) } : null },
    data() { now = readJson(nowFile(env)) || now; return { now, shift: shift(), nights: nights() } }, // half a file: the last whole one
    /** Only one that is in the list. */
    briefing(id) { nights(); const s = places.get(id); if (!s) return null; let text = null; try { text = readFileSync(docOf(s, 'briefing'), 'utf8') } catch {} return { id, text } },
  }
}
