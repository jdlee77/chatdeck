// Made-up data to look at the phone page with: "work", "over" (a shift that just ended) or "quiet" (nothing going on). It has the shape of the
// real thing, things that must not be shown included, and it goes through the same picking (bin/phoneview.mjs).
import { briefing } from './nightdocs.mjs'
const H = 3600e3, c = (blocked, working, done, idle) => ({ blocked, working, done, idle })
const task = (id, title, state, more = {}) => ({ id, title, state, report: { unsure: '' }, tries: [], ...more })
function doc(project, name, end, tasks, closing) {
  return briefing({ project, name, start: end - 7 * H, end, why: 'the time was up', repo: '/made-up/' + project, commits: tasks.some((t) => t.state === 'done') ? [{}] : [], refused: [{ at: end, refused: 'git push origin main', why: 'Nothing is sent out.' }], worse: [], warnings: [],
    night: { branch: 'night-shift/' + name, tag: 'night-shift-start/' + name, main: 'main' }, standing: { tasks, closing, checks: { start: [{ ok: true }], end: [{ ok: true }] } } })
}
export const SAMPLES = ['work', 'over', 'quiet']
/** The same two questions as bin/phonedata.mjs. */
export function sample(kind = 'work', now = Date.now()) {
  const quiet = kind === 'quiet', over = kind === 'over'
  const spaces = [{ name: 'Bill splitter', counts: quiet ? c(0, 0, 0, 2) : c(1, 2, 0, 1), conversations: [{ title: 'NEVER SHOWN: a conversation title' }], folder: '/never/shown' }, { name: 'Recipe box', counts: c(0, 0, 1, 3) }, { name: 'Holiday planner with a rather long name for a small screen', counts: c(0, 0, 0, 1) }]
  const w = (i, state, title, step) => ({ name: 'worker ' + i, model: 'sonnet', state, title, step, passes: 2 })
  const lead = { model: 'opus', busy: !over, step: over ? null : 'Testing finished work' }, meters = { five: { p: 44, up: 21, stop: 80 }, week: { p: 23, up: 9, stop: 27 } }
  const shift = quiet ? { phase: 'none', outcome: null } : { dir: '/never/shown', phase: over ? 'over' : 'work', why: over ? 'the time was up' : null, end: now + 2.6 * H, done: over ? 5 : 3, working: over ? 0 : 2, parked: 1, meters, lead,
    workers: over ? [w(1, 'free', null, null), w(2, 'free', null, null)] : [w(1, 'working', 'Say the total in words when the bill is above a hundred', 'Running the tests'), w(2, 'review', 'Round to whole cents', 'Waiting for the lead')] }
  const done = [task('T1', 'Round to whole cents', 'done', { done: 'Amounts are rounded to whole cents, and the shares add up to the bill.' }), task('T2', 'Refuse a bill of zero', 'done', { done: 'A bill of zero or less gives a clear message.' })]
  const ask = task('T3', 'Choose a currency', 'parked', { why: 'It needs your choice.', decision: { question: 'Which currencies should it know?', options: ['Only euros', 'Euros and dollars'], recommendation: 'Only euros, for now', waiting: 'The settings page' } })
  const nights = [
    { id: 'n1', project: 'Bill splitter', name: '2026-12-27', done: 2, parked: 1, state: 'waiting', dir: '/never/shown', text: doc('Bill splitter', '2026-12-27', now - H, [...done, ask], { bottomLine: 'Two tasks are finished and tested. One waits for a choice of yours.', finished: [], lookAt: ['Try a bill for three people: 10.00 now gives 3.34, 3.33 and 3.33.'], suggestions: ['Answer the question about currencies.', 'Look at the night\'s work, then keep it or leave it.'] }) },
    { id: 'n2', project: 'Recipe box', name: '2026-12-26', done: 2, parked: 0, state: 'kept', text: doc('Recipe box', '2026-12-26', now - 25 * H, done, null) },
    { id: 'n3', project: 'Recipe box', name: '2026-12-24', done: 0, parked: 1, state: 'empty', text: doc('Recipe box', '2026-12-24', now - 73 * H, [ask], null) }]
  const data = { made: true, now: { at: now, spaces, teams: quiet ? [] : [{ name: 'Checkout redesign', counts: c(0, 3, 0, 1), lead: '@t1' }] }, shift, nights: quiet ? [] : nights }
  return { data: () => data, briefing: (id) => data.nights.find((n) => n.id === id) }
}
