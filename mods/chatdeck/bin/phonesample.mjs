// Made-up data to look at the phone page with: "work", "over" (a shift that just ended), "quiet" (nothing going on) or "many" (twelve teams). It has the shape of the
// real thing, things that must not be shown included, and it goes through the same picking (bin/phoneview.mjs).
import { briefing } from './nightdocs.mjs'
const H = 3600e3, c = (blocked, working, done, idle) => ({ blocked, working, done, idle })
const task = (id, title, state, more = {}) => ({ id, title, state, report: { unsure: '' }, tries: [], ...more })
function doc(project, name, end, tasks, closing) {
  return briefing({ project, name, start: end - 7 * H, end, why: 'the time was up', repo: '/made-up/' + project, commits: tasks.some((t) => t.state === 'done') ? [{}] : [], refused: [{ at: end, refused: 'git push origin main', why: 'Nothing is sent out.' }], worse: [], warnings: [],
    night: { branch: 'night-shift/' + name, tag: 'night-shift-start/' + name, main: 'main' }, standing: { tasks, closing, checks: { start: [{ ok: true }], end: [{ ok: true }] } } })
}
const who = (name, status, title = null, more = {}) => ({ name, role: name === 'lead' ? 'lead' : 'worker', life: 'worker', parent: name === 'lead' ? null : 'lead', status, title, address: '@never-shown', ...more })
const tie = (a, b, n, more = {}) => ({ a, b, n, direct: 0, via: 0, recent: 0, ...more })
/** Made-up teams for the map: one with a helper and two that write to each other, and a full one. */
const teams = () => [
  { id: 'checkout', name: 'Checkout redesign', members: [who('lead', 'working'), who('api', 'working', 'Refuse a card that has expired'), who('screens', 'blocked', 'Show the total above the pay button'), who('tests', 'idle'), who('icons', 'done', 'Draw the card icons', { role: 'helper', life: 'short', parent: 'screens' })],
    ties: [tie('lead', 'api', 6, { recent: 2 }), tie('lead', 'screens', 3), tie('lead', 'tests', 1), tie('api', 'screens', 4, { direct: 4 })], log: [{ text: 'NEVER SHOWN: a message' }],
    questions: [{ id: 'Q4', from: 'screens', at: Date.now() - 12 * 60000, q: 'Where should the total go?', why: 'The pay button moves down when the total is above it.', more: true, details: 'NEVER SHOWN: the details', undo: true, desk: false, options: [{ name: 'Above the button', note: 'Seen before paying', best: true }, { name: 'Below the button' }] }, { id: 'Q5', from: 'lead', at: Date.now() - 3 * 60000, q: 'Which cards do you want to accept?', many: true, desk: false, options: [{ name: 'Visa', best: true }, { name: 'Mastercard', best: true }, { name: 'American Express', note: 'Costs more' }] }] },
  { id: 'big', name: 'Everything at once', members: [who('lead', 'done'), ...['search', 'importer', 'a-rather-long-name', 'printing', 'sign-in', 'backup', 'languages', 'speed'].map((n, i) => who(n, ['working', 'done', 'working', 'idle'][i % 4], i % 4 === 3 ? null : 'Task ' + (i + 1) + ' of the big list, with a title that takes more than one line on a phone'))],
    ties: [tie('lead', 'search', 14, { recent: 1 }), tie('lead', 'printing', 2), tie('importer', 'backup', 2, { via: 2 })],
    questions: [{ id: 'Q9', from: 'lead', at: Date.now() - 20 * 60000, q: 'May I push the finished work to GitHub?', desk: true, options: [{ name: 'Yes' }, { name: 'Not yet', best: true }] }] },
]
const counted = (l) => l.map((t) => ({ ...t, counts: t.members.reduce((x, m) => ({ ...x, [m.status]: x[m.status] + 1 }), c(0, 0, 0, 0)) }))
const more = () => Array.from({ length: 10 }, (_, i) => ({ id: 'more-' + i, name: ['Photo album', 'Garden plan', 'Invoices', 'Weather station', 'Running club', 'Choir', 'Bike repairs', 'Book list', 'House move', 'Chess clock'][i], members: [who('lead', i % 3 ? 'working' : 'idle'), ...Array.from({ length: 1 + (i % 5) }, (_, j) => who('worker-' + (j + 1), ['working', 'idle', 'done'][(i + j) % 3]))], ties: [tie('lead', 'worker-1', i)] }))
export const SAMPLES = ['work', 'over', 'quiet', 'many']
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
  const data = { made: true, now: { at: now, spaces, teams: counted(quiet ? [] : kind === 'many' ? [...teams(), ...more()] : teams()) }, shift, nights: quiet ? [] : nights }
  // Conversations as bin/transcript.mjs gives them, with things in them that must not get to the phone.
  const at = (m) => new Date(now - m * 60000).toISOString(), said = (k, m, text) => ({ k, ts: at(m), text }), did = (icon, what) => ({ k: 'tool', icon, verb: 'NEVER SHOWN', what, detail: 'NEVER SHOWN: ' + what, result: 'NEVER SHOWN' })
  const items = (who) => [said('user', 30, who.role === 'lead' ? 'Make paying easier. The total should always be in sight.' : '<team-message from="lead" to="' + who.name + '">Please take **' + (who.title || 'the next step') + '**. Keep it small, and say when you are stuck.</team-message>'),
    said('text', 29, 'I start by looking at how the page works now.'), did('read', 'src/pay.js'), did('read', 'src/card.js'), did('run', 'npm test'), said('text', 24, 'Found it. The total is worked out twice, and the second time it forgets the tip:\n\n```js\nconst secret = "NEVER SHOWN"\n```\n\nTwo things to do:\n\n- work it out **once**\n- show it above the button'), did('edit', 'src/pay.js'), did('run', 'npm test'),
    said('user', 9, '<team-message from="api" to="' + who.name + '">The test shop uses password: NEVER-SHOWN-1. Try it with an expired card.</team-message>'), said('text', 4, who.status === 'blocked' ? 'I can\'t go on without a choice: should the total go above or below the button? I asked you.' : 'All tests pass. I look it over once more.')]
  const find = (id, ...names) => { const x = data.now.teams.find((y) => y.id === id), l = names.map((n) => x?.members.find((m) => m.name === n)); return l.every(Boolean) && x ? { x, l } : null }
  return { data: () => data, may: () => ({ over: 'status', many: 'read' }[kind] ?? 'answer'),
    talk(id, who, have) { const f = find(id, who); return f && { talk: have === 1 ? { same: true } : { size: 1, earlier: true, items: items(f.l[0]) }, who: f.l[0], names: f.x.members.map((m) => m.name) } },
    between(id, a, b, have) { const f = find(id, a, b); return f && (have === 1 ? { same: true } : { size: 1, earlier: false, items: [{ from: a, t: at(12), text: 'Which amount do you want to show, with or without the tip?' }, { from: b, t: at(11), text: 'With the tip. The page never adds anything itself.' }, { from: a, t: at(8), text: 'Good, then I send one number. Use `total`.' }] }) },
    answer: async (id, qid) => { const x = data.now.teams.find((y) => y.id === id), q = x?.questions?.find((y) => y.id === qid); if (!q) return { ok: false, why: 'gone' }; if (q.desk) return { ok: false, why: 'desk' }; x.questions = x.questions.filter((y) => y !== q); return { ok: true } },
    briefing: (id) => data.nights.find((n) => n.id === id) }
}
