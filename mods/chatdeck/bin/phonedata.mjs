// Where the phone page's data comes from (specs/phone-page.md): Chatdeck's own records. It only reads, and it picks nothing: what may be shown is
// bin/phoneview.mjs.
import { join, basename } from 'node:path'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { events, lines, standing, outcomeFile, docOf, tally, limitsNow } from './nightstate.mjs'
import { dataHome, readJson } from './store.mjs'
import { shiftNow, viewOf } from './nightview.mjs'
import { readTranscript } from './transcript.mjs'
import { newestLimits, weekEnd, WEEK } from './limits.mjs'
import { liveUsage } from './usage.mjs'
import { memberContext } from './context.mjs'
import { isBetween } from './teammap.mjs'
import { levelOf, CHATS } from './phonerules.mjs'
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
/** Written by lib/phonenow.js while reading is allowed: { team: { member: { path: the file with its conversation } } }. With Full control also { addr, folder } of each, and the ordinary conversations
 *  under CHATS: { id: { path, addr, folder, name, app, space, status } }. Files, folders and addresses never leave the computer. */
export const talkFile = (env = process.env) => join(home(env), 'talk.json')
/** Where the page's program leaves what Chatdeck is to do (lib/phonedo.js), with the answers in done/. */
export const doFolder = (env = process.env) => join(home(env), 'do')
const TURNS = '20', MESSAGES = 60
const RECENT = 12 * 3600e3, ASK_GIT = 60000
const idOf = (dir) => createHash('sha256').update(dir).digest('hex').slice(0, 16)

/** used: bin/usage.mjs liveUsage, told apart for tests. */
export function phoneData(env = process.env, clock = Date.now, used = liveUsage(env, clock)) {
  const sessions = join(dataHome(env), 'sessions')
  /** The account's limits, and the tokens used here since the weekly one began. */
  function use() { used.look(); return { ...limitsNow(env, clock()), tokens: used.since(weekEnd(newestLimits(sessions)?.rate_limits.seven_day?.resets_at * 1000, clock()) - WEEK) } }
  /** A member with how full its conversation is and how often it was compacted. */
  const full = (m) => (/^[\w-]+$/.test(m.session ?? '') ? { ...m, context: memberContext(readJson(join(sessions, 'session-' + m.session + '.json'))), compacted: used.compactions(m.session) } : m)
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
  /** An agent whose conversation may be opened. */
  function agent(id, name) {
    const x = own(own(readJson(talkFile(env)), id), name); if (!x) return null
    if (id === CHATS) return { ...x, to: x.name, who: { name: x.app, role: 'lead' }, names: [] }
    const tm = inTeam(id, name); return tm && { ...x, to: name + ' in ' + tm.name, who: tm.members.find((m) => m.name === name), names: tm.members.map((m) => m.name) }
  }
  return {
    may: () => levelOf(readJson(mayFile(env))?.level),
    /** The ordinary conversations. */
    chats: () => Object.entries(own(readJson(talkFile(env)), CHATS) ?? {}).map(([id, x]) => ({ id, ...x })),
    /** Whom a message is for: { addr, folder, to: as the list on the computer tells it, worker: whether a lead is over it }, or null. */
    agent(id, who) { const x = agent(id, who); return x?.addr ? { addr: x.addr, folder: x.folder, to: x.to, worker: x.who.role !== 'lead' } : null },
    /** A conversation, as the chat in Chatdeck reads it and with the same cache. have: the size of the log the asker has seen. */
    talk(id, who, have) {
      const x = agent(id, who), file = x?.path; if (!x) return null
      return { talk: !file || !existsSync(file) ? { size: 0, items: [] } : JSON.parse(readTranscript([file, '--turns', TURNS, '--cache', join(dataHome(env), 'cache'), ...(have ? ['--have', String(have)] : [])])), who: x.who, names: x.names }
    },
    /** What two members wrote to each other. */
    between(id, a, b, have) {
      if (!inTeam(id, a, b)) return null
      const file = join(dataHome(env), 'teams', id, 'log.jsonl'); let size = 0; try { size = statSync(file).size } catch {} if (have && have === size) return { same: true }
      const all = lines(file).filter((e) => isBetween(e) && ((e.from === a && e.to === b) || (e.from === b && e.to === a))); return { size, earlier: all.length > MESSAGES, items: all.slice(-MESSAGES) }
    },
    /** A question as it is now, while it is open and its team is on the page: { team: its name, q }, or null. */
    asked(id, qid) { const x = inTeam(id), q = x && readJson(join(dataHome(env), 'teams', id, 'questions.json'), []).find((y) => y.id === qid && y.status === 'open'); return q ? { team: x.name, q: asShaped(q) } : null },
    data() { now = readJson(nowFile(env)) || now; return { now: now && { ...now, teams: now.teams?.map((x) => ({ ...x, members: x.members?.map(full) })) }, use: use(), shift: shift(), nights: nights() } }, // half a file: the last whole one
    /** Only one that is in the list. */
    briefing(id) { nights(); const s = places.get(id); if (!s) return null; let text = null; try { text = readFileSync(docOf(s, 'briefing'), 'utf8') } catch {} return { id, text } },
  }
}
