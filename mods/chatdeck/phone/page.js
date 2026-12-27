// The phone page in the browser. It only draws what /data gives it, always as text and never as HTML. Words and colours: bin/looks.mjs.
import { DARK, STATUSES, statusWord, statusColor, shiftNumbers, METERS, meterLook, workerLook, leadStep, noShift, shiftLine, nightWord } from '/looks.mjs'
import { blocks, pieces } from '/brief.js'

const page = document.getElementById('page'), EVERY = 10000, OLD = 30000
for (const [k, v] of Object.entries(DARK)) document.documentElement.style.setProperty('--' + k, v)
/** An element: el('p.quiet', { onclick }, child, …). A child that is a string becomes text. */
function el(what, props, ...kids) {
  const [tag, ...cls] = what.split('.'), e = document.createElement(tag); e.className = cls.join(' ')
  const { color, ...rest } = props || {}; if (color) e.style.color = color
  Object.assign(e, rest); e.append(...kids.flat().filter((x) => x != null && x !== false)); return e
}
const colour = (st) => statusColor(DARK, st)
const dot = (c) => { const e = el('span.dot'); e.style.background = c; return e }
const section = (title, ...kids) => el('section', null, el('h2', null, title), ...kids)
const ago = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 5 ? 'just now' : s < 90 ? s + ' seconds ago' : s < 5400 ? Math.round(s / 60) + ' minutes ago' : Math.round(s / 3600) + ' hours ago' }

// ---- the parts ----
function group(x) {
  const some = STATUSES.filter((s) => x.counts[s] > 0)
  return el('div.row', null, el('div.grow', null, x.name), el('div.counts', null, some.length ? some.map((s) => el('span', { color: colour(s) }, dot(colour(s)), x.counts[s] + ' ' + statusWord(s))) : el('span.quiet', null, 'no conversations')))
}
function meter(name, m, over) {
  const x = meterLook(m, over), fill = el('i'), track = el('div.track', null, fill), at = (p) => Math.max(0, Math.min(100, p)) + '%'
  fill.style.width = at(m?.p ?? 0); if (x.near) fill.style.background = DARK.working
  if (x.stop != null) { const mark = el('u'); mark.style.left = at(x.stop); track.append(mark) }
  return el('div.limit', null, el('div.meter', null, el('span', null, name), el('span', null, x.text)), track, el('p.quiet', null, x.note))
}
function worker(name, model, word, color, title, step) {
  return el('div.part', null, el('div.row', { style: 'padding:0;min-height:0' }, el('div.grow', null, el('b', null, name), el('span', { color }, ' ' + word)), el('span.quiet', null, model)), title && el('div', null, title), step && el('div.quiet', null, step))
}
function shift(v) {
  if (!v?.lead) return el('p.quiet', null, noShift(v || { phase: 'none' }))
  const over = v.phase === 'over', say = shiftLine(v)
  return el('div.card', null,
    say && el('div.row', null, say),
    el('div.numbers', null, shiftNumbers(v, Date.now()).map((x) => el(x.name === 'left' ? 'div.time' : 'div', null, el('b', x.status ? { color: colour(x.status) } : null, String(x.n)), el('span', null, x.name)))),
    el('div.part', null, METERS.map(([id, name]) => meter(name, v.meters?.[id], over))),
    worker('lead', v.lead.model, leadStep(v), v.lead.busy ? DARK.working : DARK.muted),
    v.workers.map((w) => { const l = workerLook(w, over); return worker(w.name, w.model, l.word, l.status === 'idle' ? DARK.muted : colour(l.status), w.title, l.status === 'working' ? w.step : null) }))
}
const nights = (l) => (l.length ? el('div.card', null, l.map((n) => el('button.row', { type: 'button', onclick: () => { location.hash = 'briefing-' + n.id } }, el('div.grow', null, el('div', null, n.project), el('div.quiet', null, n.name)), el('div.counts', null, el('span', { color: n.state === 'waiting' ? DARK.working : DARK.muted }, nightWord(n.state)), el('span.quiet', null, n.done + ' done, ' + n.parked + ' parked')))))
  : el('p.quiet', null, 'No Night Shift has run yet.'))
const line = (t) => pieces(t).map((p) => (p.k ? el({ b: 'b', i: 'i', c: 'code' }[p.k], null, p.t) : p.t))
const drawBlock = (b) => (b.items ? el(b.k, null, b.items.map((x) => el('li', null, line(x.t), x.sub.length > 0 && el('ul', null, x.sub.map((s) => el('li', null, line(s))))))) : b.k === 'code' ? el('pre', { tabIndex: 0 }, el('code', null, b.t)) : el(b.k, null, line(b.t)))

// ---- what is on screen ----
let data = null, lost = false, brief = null
const open = () => (/^#briefing-([\w-]+)$/.exec(location.hash) || [])[1] || null
function main() {
  const d = data, age = Date.now() - (d.now.at ?? 0), empty = !d.now.spaces.length && !d.now.teams.length
  return [el('header', null, el('h1', null, 'Chatdeck'), !lost && el('span.quiet', null, d.now.at ? ago(age) : '')),
    d.made && el('p.quiet', null, 'Made-up data, to look at the page.'),
    lost ? el('p.warn', null, 'Can\'t reach the computer. This was ' + ago(age) + '.') : age > OLD && el('p.warn', null, 'Chatdeck hasn\'t reported for a while, so this may be out of date.'),
    section('Now', empty ? el('p.quiet', null, 'Nothing is open.') : el('div.card', null, d.now.spaces.map(group))), d.now.teams.length > 0 && section('Teams', el('div.card', null, d.now.teams.map(group))),
    section('Night Shift', shift(d.shift)), section('Morning Briefings', nights(d.nights))]
}
function briefing(id) {
  const back = el('header', null, el('button.back', { type: 'button', onclick: () => { location.hash = '' } }, '‹ Back'))
  if (brief?.id !== id) return [back, el('p.quiet', null, 'Opening…')]
  return [back, brief.text == null ? el('p.warn', null, 'This briefing can\'t be opened right now.') : el('article.brief', null, blocks(brief.text).map(drawBlock))]
}
let place = null, ready = false
function draw() {
  const id = open(), here = id || '', moved = here !== place, has = Boolean(id) && brief?.id === id
  if (id && !moved && has === ready) return // a briefing doesn't change, and drawing it again would lose the place and the selection
  place = here; ready = has
  if (id) page.replaceChildren(...briefing(id)); else if (data) page.replaceChildren(...main().filter(Boolean)); else page.replaceChildren(el('p.quiet', null, lost ? 'Can\'t reach the computer.' : 'Looking…'))
  if (moved) scrollTo(0, 0)
}
const get = async (path) => { const r = await fetch(path, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(String(r.status)); return r.json() }
async function look() { try { data = await get('/data'); lost = false } catch { lost = true } draw() }
async function go() {
  const id = open(); draw()
  if (id && brief?.id !== id) { let b; try { b = { id, text: (await get('/briefing/' + id)).text } } catch { b = { id, text: null } } if (open() === id) { brief = b; draw() } }
}
addEventListener('hashchange', go)
document.addEventListener('visibilitychange', () => { if (!document.hidden) look() })
setInterval(() => { if (!document.hidden) look() }, EVERY)
look(); go()
