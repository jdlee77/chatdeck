// What the phone page may show (specs/phone-page.md), picked field by field. PURE. Nothing gets on the page by being in the data:
// a new field in Chatdeck stays off it until it is named here.
import { STATUSES } from './looks.mjs'
import { parentOf } from './subtasks.mjs'
const text = (x) => (typeof x === 'string' ? x : null), num = (x) => (Number.isFinite(x) ? x : null), list = (x) => (Array.isArray(x) ? x : [])
const counts = (c) => Object.fromEntries(STATUSES.map((s) => [s, num(c?.[s]) ?? 0]))
const group = (x) => ({ name: text(x?.name) || 'No name', counts: counts(x?.counts) })
const meter = (m) => (m ? { p: num(m.p) ?? 0, up: num(m.up), stop: num(m.stop) } : null)

// A task's title is written for the list, with two exceptions that the board makes out of messages: "From <who>: <what they said>" (bin/taskgate.mjs, team send) and
// "T9 part: <what the helper was told>" (team start). Those say whose or what they are instead. Code and names of files are taken out of any title.
const SAID = /^\s*From ([\w-]+):/i, PART = /^\s*T\d+ part:/i, CODE = /`[^`]*`/g, PATH = /(?:\b[a-z]:|~|\.{1,2})?[\\/](?:[\w@.-]+[\\/])*[\w@.-]*[\w-]|\b[\w@.-]+(?:[\\/][\w@.-]+)*\.(?:[cm]?[jt]sx?|json|md|html?|s?css|py|rb|go|rs|java|kt|swift|cs|cpp|c|h|php|sql|sh|ps1|ya?ml|toml|ini|txt|csv|lock|env|xml|svg|png)\b|\B\.env\b|\b[\w@.-]+(?:[\\/][\w@.-]+){2,}/gi
const PRODUCT = /^(?:node|next|vue|nuxt|three|express|react)\.js$/i
/** What may be shown of a task's title, or null. tasks: the team's board. */
export function shownTitle(task, tasks = []) {
  const t = text(task?.title), who = t && SAID.exec(t)?.[1].toLowerCase(); if (!t) return null
  if (who) return 'A message from ' + who
  if (PART.test(t)) { const id = parentOf(task), whole = tasks.find((x) => x !== task && x.id === id), title = whole && !PART.test(whole.title) && shownTitle(whole, tasks); return title ? 'Part of: ' + title : 'Part of another task' }
  return t.replace(CODE, 'some code').replace(PATH, (x, at) => (PRODUCT.test(x) || (/^[\\/]/.test(x) && /\w/.test(t[at - 1] || '')) ? x : 'a file'))
}

/** A team's map: who is in it, who helps whom, how each is doing, the title of its task on the team's board, and how many messages went between two. Never what was said. */
const member = (m) => ({ name: text(m?.name) || 'No name', role: text(m?.role), life: text(m?.life), parent: text(m?.parent), status: STATUSES.includes(m?.status) ? m.status : 'idle', title: shownTitle(m) })
const tie = (x) => ({ a: text(x?.a), b: text(x?.b), n: num(x?.n) ?? 0, direct: num(x?.direct) ?? 0, via: num(x?.via) ?? 0, recent: num(x?.recent) ?? 0 })
/** What a team asks the person: shown whole, so it can name code and files. Its Details stay on the computer. */
const question = (q) => ({ id: text(q?.id), from: text(q?.from), at: num(q?.at), q: text(q?.q) || 'A question', why: text(q?.why), many: q?.many === true, more: q?.more === true, options: list(q?.options).map((o) => ({ name: text(o?.name) || '', note: text(o?.note), best: o?.best === true })) })
const team = (x) => ({ ...group(x), id: text(x?.id), questions: list(x?.questions).map(question), members: list(x?.members).map(member), ties: list(x?.ties).map(tie) })
/** Spaces and teams: a name and how many conversations are in each state. No titles of conversations and no folders. */
export const pickNow = (n) => ({ at: num(n?.at), spaces: list(n?.spaces).map(group), teams: list(n?.teams).map(team) })
/** v: what bin/nightview.mjs says about a shift. */
export function pickShift(v) {
  if (!v) return null
  if (!v.lead) return { phase: text(v.phase) } // not why it didn't start: that can name folders and commands
  return { phase: text(v.phase), end: num(v.end), broke: v.broke === true, done: num(v.done), working: num(v.working), parked: num(v.parked), meters: { five: meter(v.meters?.five), week: meter(v.meters?.week) },
    lead: { model: text(v.lead.model), busy: v.lead.busy === true, step: text(v.lead.step) },
    workers: list(v.workers).map((w) => ({ name: text(w.name), model: text(w.model), state: text(w.state), title: shownTitle(w), step: text(w.step) })) }
}
/** The list of briefings. One is asked for by its id, never by a path. */
export const pickNights = (l) => list(l).map((n) => ({ id: text(n.id), project: text(n.project), name: text(n.name), done: num(n.done), parked: num(n.parked), state: text(n.state) }))
export const pickBriefing = (n) => (n ? { id: text(n.id), text: text(n.text) || 'There is no briefing for this night.' } : null)
