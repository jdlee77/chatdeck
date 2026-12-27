// What the phone page may show (specs/phone-page.md), picked field by field. PURE. Nothing gets on the page by being in the data:
// a new field in Chatdeck stays off it until it is named here.
import { STATUSES } from './looks.mjs'
const text = (x) => (typeof x === 'string' ? x : null), num = (x) => (Number.isFinite(x) ? x : null), list = (x) => (Array.isArray(x) ? x : [])
const counts = (c) => Object.fromEntries(STATUSES.map((s) => [s, num(c?.[s]) ?? 0]))
const group = (x) => ({ name: text(x?.name) || 'No name', counts: counts(x?.counts) })
const meter = (m) => (m ? { p: num(m.p) ?? 0, up: num(m.up), stop: num(m.stop) } : null)

/** A team's map: who is in it, who helps whom, how each is doing, the title of its task on the team's board, and how many messages went between two. Never what was said. */
const member = (m) => ({ name: text(m?.name) || 'No name', role: text(m?.role), life: text(m?.life), parent: text(m?.parent), status: STATUSES.includes(m?.status) ? m.status : 'idle', title: text(m?.title) })
const tie = (x) => ({ a: text(x?.a), b: text(x?.b), n: num(x?.n) ?? 0, direct: num(x?.direct) ?? 0, via: num(x?.via) ?? 0, recent: num(x?.recent) ?? 0 })
const team = (x) => ({ ...group(x), id: text(x?.id), members: list(x?.members).map(member), ties: list(x?.ties).map(tie) })
/** Spaces and teams: a name and how many conversations are in each state. No titles of conversations, questions or folders. */
export const pickNow = (n) => ({ at: num(n?.at), spaces: list(n?.spaces).map(group), teams: list(n?.teams).map(team) })
/** v: what bin/nightview.mjs says about a shift. */
export function pickShift(v) {
  if (!v) return null
  if (!v.lead) return { phase: text(v.phase) } // not why it didn't start: that can name folders and commands
  return { phase: text(v.phase), end: num(v.end), broke: v.broke === true, done: num(v.done), working: num(v.working), parked: num(v.parked), meters: { five: meter(v.meters?.five), week: meter(v.meters?.week) },
    lead: { model: text(v.lead.model), busy: v.lead.busy === true, step: text(v.lead.step) },
    workers: list(v.workers).map((w) => ({ name: text(w.name), model: text(w.model), state: text(w.state), title: text(w.title), step: text(w.step) })) }
}
/** The list of briefings. One is asked for by its id, never by a path. */
export const pickNights = (l) => list(l).map((n) => ({ id: text(n.id), project: text(n.project), name: text(n.name), done: num(n.done), parked: num(n.parked), state: text(n.state) }))
export const pickBriefing = (n) => (n ? { id: text(n.id), text: text(n.text) || 'There is no briefing for this night.' } : null)
