// What the main page says at a glance: what needs you, and one line for each section while it is closed. It works on what /data gives and draws nothing.
import { STATUSES, some, countWord, noShift, shiftLine, left } from '/looks.mjs'

/** The states of all of them together in words, what is idle only when nothing else is: "1 needs you, 3 working". */
function together(groups, none) {
  const n = Object.fromEntries(STATUSES.map((s) => [s, groups.reduce((a, x) => a + x.counts[s], 0)])), busy = STATUSES.filter((s) => s !== 'idle' && n[s] > 0)
  return busy.length ? busy.map((s) => countWord(n[s], s)).join(', ') : n.idle ? 'all idle' : none
}
export const teamLink = (x) => (x.members.length ? 'team-' + encodeURIComponent(x.id) : null)
/** What needs you, most pressing first: [{ name, what, go }]. go: the address a tap leads to, or null. */
export function needs(d) {
  const { teams, spaces } = d.now, wait = d.nights.filter((n) => n.state === 'waiting'), trouble = ['cut', 'refused'].includes(d.shift?.phase)
  return [
    ...teams.filter((x) => x.questions.length || x.counts.blocked).map((x) => ({ name: x.name, what: x.questions.length ? some(x.questions.length, 'question') + ' for you' : countWord(x.counts.blocked, 'blocked'), go: teamLink(x) })),
    ...spaces.filter((x) => x.counts.blocked).map((x) => ({ name: x.name, what: some(x.counts.blocked, 'conversation') + (x.counts.blocked === 1 ? ' needs' : ' need') + ' you', go: null })),
    ...(trouble ? [{ name: 'Night Shift', what: noShift(d.shift), go: null }] : []),
    ...(wait.length === 1 ? [{ name: wait[0].project, what: 'Morning Briefing to review', go: 'briefing-' + wait[0].id }] : wait.length ? [{ name: 'Morning Briefings', what: wait.length + ' to review', go: 'open-nights' }] : [])]
}
const SHIFT = { cut: 'was cut off', refused: 'didn\'t start', starting: 'starting' }
/** The line of each section while it is closed. */
export function glance(d, now) {
  const v = d.shift, wait = d.nights.filter((n) => n.state === 'waiting').length
  return {
    now: d.now.at ? together(d.now.spaces, 'nothing is open') : 'not known yet', teams: together(d.now.teams, 'nobody at work'),
    shift: v?.lead ? shiftLine(v) ?? left(v.end - now) + ' left, ' + v.done + ' done, ' + v.parked + ' parked' : SHIFT[v?.phase] ?? 'not running',
    nights: wait ? wait + ' to review' : d.nights.length ? 'latest: ' + d.nights[0].name : 'none yet' }
}
