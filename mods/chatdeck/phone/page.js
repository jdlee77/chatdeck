// The phone page in the browser. It only draws what /data gives it, always as text and never as HTML. Words and colours: bin/looks.mjs.
import { DARK, STATUSES, some as many, statusWord, countWord, statusColor, shiftNumbers, METERS, meterLook, workerLook, leadStep, noShift, shiftLine, nightWord, left } from '/looks.mjs'
import { blocks, pieces } from '/brief.js'
import { needs, glance, teamLink, clusters, wants } from '/home.js'
import { universe } from '/universe.js'
import { drawer } from '/drawer.js'

const [page, top, grip] = ['page', 'top', 'grip'].map((x) => document.getElementById(x)), EVERY = 10000, OLD = 30000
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
/** go: where a tap leads. */
function group(x, go) {
  const some = STATUSES.filter((s) => x.counts[s] > 0)
  return el(go ? 'button.row' : 'div.row', go ? { type: 'button', onclick: () => { location.hash = go } } : null, el('div.grow', null, el('div', null, x.name), x.questions?.length > 0 && el('div', { color: DARK.blocked }, many(x.questions.length, 'question') + ' for you')), el('div.counts', null, some.length ? some.map((s) => el('span', { color: colour(s) }, dot(colour(s)), countWord(x.counts[s], s))) : el('span.quiet', null, 'no conversations')))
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
let data = null, got = 0, lost = false, brief = null, locked = false, said = null, tapped = true, touched = Date.now(), leaving = false, idle = Infinity // idle: how long without a tap, as the computer says
const lockButton = () => el('button.lock', { type: 'button', onclick: lockUp }, 'Lock')
const open = () => (/^#briefing-([\w-]+)$/.exec(location.hash) || [])[1] || null
const atMap = () => !locked && data && !open() // the universe with the drawer; the PIN and a briefing are pages without it
const openShift = () => location.hash === '#shift'
const openTeam = () => { const id = (/^#team-(.+)$/.exec(location.hash) || [])[1]; try { return id ? decodeURIComponent(id) : null } catch { return null } }
const backTo = (name) => el('header', null, el('button.back', { type: 'button', onclick: () => { location.hash = '' } }, name ? '‹ All' : '‹ Back'), name ? el('h1', null, name) : el('span.grow'), lockButton())
/** How old what is shown is, when that needs saying. */
const stale = (d, what) => { const age = Date.now() - (d.now.at ?? 0); return lost ? el('p.warn', null, 'Can\'t reach the computer. This was ' + ago(Date.now() - got) + '.') : age > OLD && el('p.warn', null, d.now.at ? 'Chatdeck isn\'t reporting. ' + what + ' from ' + ago(age) + '.' : 'Chatdeck hasn\'t reported yet. Is it open on the computer?') }
// Which sections are open is kept on the phone: their names only, nothing that was shown.
const KEPT = 'chatdeck-open', opened = new Set((() => { try { return JSON.parse(localStorage.getItem(KEPT)) || [] } catch { return [] } })())
function turn(id, on = !opened.has(id)) { if (on) opened.add(id); else opened.delete(id); try { localStorage.setItem(KEPT, JSON.stringify([...opened])) } catch {} draw() }
/** A section that opens and closes with a tap. inside(): what is in it, made only while it is open. */
function fold(id, title, line, inside) {
  const on = opened.has(id)
  return el('section.fold', null, el('h2', null, el('button.row', { type: 'button', id: 'fold-' + id, ariaExpanded: String(on), onclick: () => turn(id) }, el('span', null, title), el('span.grow.line', null, on ? '' : line), el('span.' + (on ? 'less' : 'more')))), on && inside())
}
const needRow = (x) => el(x.go ? 'button.row' : 'div.row', x.go ? { type: 'button', onclick: () => { if (x.go === 'open-nights') turn('nights', true); else location.hash = x.go } } : null, dot(DARK.blocked), el('div.grow', null, el('div', null, x.name), el('div.quiet', null, x.what)), x.go && el('span.go-on', null, '›'))
/** Over the map: what you look at, how old it is and Lock. */
function bar() {
  const d = data, age = Date.now() - (d.now.at ?? 0), t = openTeam(), name = openShift() ? 'Night Shift' : t && (d.now.teams.find((x) => x.id === t)?.name ?? 'Team')
  return [name ? backTo(name) : el('header', null, el('h1', null, 'Chatdeck'), !lost && el('span.quiet', null, d.now.at && age <= OLD ? ago(age) : ''), lockButton()),
    d.made && !name && el('p.quiet', null, 'Made-up data, to look at the page.'), stale(d, name ? 'This is' : 'Now and Teams are'),
    !name && d.now.at && !clusters(d).length && el('p.quiet.nobody', null, 'No team is at work right now.')]
}
/** What the handle of the drawer says. */
function handle() {
  const t = data.now.teams.find((x) => x.id === openTeam()), n = needs(data).length, want = t ? wants(t) : !openShift() && n ? many(n, 'thing') + (n === 1 ? ' needs you' : ' need you') : null
  return [el('i'), el('span', want ? { color: DARK.blocked } : null, want ?? (t || openShift() ? 'What each one works on' : 'Nothing needs you right now'))]
}
function main() {
  const d = data, need = needs(d), at = glance(d, Date.now())
  return [
    (d.now.at || need.length > 0) && section('Needs you', need.length ? el('div.card', null, need.map(needRow)) : el('p.quiet', null, 'Nothing needs you right now.')),
    el('div.folds', null,
      fold('now', 'Now', at.now, () => (!d.now.at ? el('p.quiet', null, 'Not known yet.') : d.now.spaces.length ? el('div.card', null, d.now.spaces.map((x) => group(x))) : el('p.quiet', null, 'Nothing is open.'))),
      d.now.teams.length > 0 && fold('teams', 'Teams', at.teams, () => el('div.card', null, d.now.teams.map((x) => group(x, teamLink(x))))),
      fold('shift', 'Night Shift', at.shift, () => shift(d.shift)), fold('nights', 'Morning Briefings', at.nights, () => nights(d.nights)))]
}
function briefing(id) {
  const back = backTo()
  if (brief?.id !== id) return [back, el('p.quiet', null, 'Opening…')]
  return [back, brief.text == null ? el('p.warn', null, 'This briefing can\'t be opened right now.') : el('article.brief', null, blocks(brief.text).map(drawBlock))]
}
/** What a team asks. It is answered on the computer. */
const question = (q) => el('div.part', null, el('div.quiet', null, [q.from, q.at && ago(Date.now() - q.at)].filter(Boolean).join(', ')), el('div', null, el('b', null, q.q)), q.why && el('div.quiet', null, q.why),
  q.options.length > 0 && el('div.quiet', null, q.many ? 'Pick any:' : 'Pick one:'), q.options.length > 0 && el('ul.choices', null, q.options.map((o) => el('li', null, o.name, o.best && el('span.best', null, 'Recommended'), o.note && el('div.quiet', null, o.note)))), q.more && el('div.quiet', null, 'There are more details on the computer.'))
/** A team in words: what it asks and what each works on. Its map is its place in the universe. */
function team(id) {
  const x = data.now.teams.find((t) => t.id === id); if (!x) return [el('p.quiet', null, 'This team isn\'t at work any more.')]
  const asks = x.questions.length
  return [asks > 0 && el('p.stopped', { role: 'status' }, (x.counts.working ? 'Waiting for you' : 'Stopped: waiting for you') + ' on ' + many(asks, 'question') + '. Answer on the computer.'),
    asks > 0 && section('Questions for you', el('div.card', null, x.questions.map(question))), asks > 0 && el('h2', null, 'Team'),
    el('div.card', null, x.members.map((m) => worker(m.name, m.role === 'lead' ? '' : m.role === 'helper' && m.parent ? 'helps ' + m.parent : '', statusWord(m.status), colour(m.status), m.title, null)))]
}
// The PIN box: the only thing on the page until the PIN is right.
const SAID = { wrong: (x) => 'That isn\'t the PIN. ' + (x.left === 1 ? 'One try' : x.left + ' tries') + ' left before it locks.', wait: (x) => 'Too many wrong PINs. Try again in ' + left(Math.max(60000, x.ms)) + '.', off: () => 'The page is switched off. Switch it on again at the computer.', lost: () => 'Can\'t reach the computer.' }
function pinBox() {
  const box = el('input', { type: 'password', inputMode: 'numeric', autocomplete: 'off', maxLength: 6, id: 'pin' }), go = el('button.go', { type: 'submit' }, 'Open')
  box.setAttribute('pattern', '[0-9]*'); box.oninput = () => { box.value = box.value.replace(/\D/g, ''); if (box.value.length === 6) enter(box, go) }
  const say = el('p.warn', { role: 'alert' }, said ? SAID[said.why](said) : '')
  return [el('form.pin', { onsubmit: (e) => { e.preventDefault(); enter(box, go) } }, el('h1', null, 'Chatdeck'), el('label.quiet', { htmlFor: 'pin' }, 'PIN'), box, go, say)]
}
async function enter(box, go) {
  if (go.disabled || !box.value) return; go.disabled = true; box.blur()
  let r; try { r = await send('/pin', { pin: box.value }) } catch { r = { why: 'lost' } }
  if (r.ok) { said = null; locked = false; leaving = false; tapped = true; touched = Date.now(); place = null; page.replaceChildren(el('p.quiet', null, 'Looking…')); await look(); showBriefing() } else { said = r; place = null; draw(); document.getElementById('pin')?.focus() }
}
/** Nothing of what was shown stays on the page. */
function shut(why) { data = null; brief = null; locked = true; said = why || null; place = null; draw() }
function lockUp() { leaving = true; shut(); leave() }
async function leave() { try { await send('/lock', {}); leaving = false } catch {} } // tried again until the computer has heard it

let place = null, ready = false
let covered = 0
const sky = universe(document.getElementById('sky'), { onTeam: (id) => { location.hash = id }, onOwn: (yes) => document.body.classList.toggle('own', yes) })
const panel = drawer(document.getElementById('drawer'), grip, { top: () => top.offsetHeight, onSize: (px) => { covered = px; sky.room(top.offsetHeight, px) } })
document.getElementById('center').onclick = () => sky.aim()
function draw() {
  const id = open(), tm = openTeam(), here = locked ? 'pin' : id || (tm ? 'team ' + tm : openShift() ? 'shift' : ''), moved = here !== place, has = Boolean(id) && brief?.id === id
  if ((locked || id) && !moved && has === ready) return // what is typed, or the place in a briefing, would be lost
  place = here; ready = has; const at = document.activeElement?.id, map = Boolean(atMap()), before = document.body.classList.contains('map')
  document.body.classList.toggle('map', map)
  if (map) {
    top.replaceChildren(...bar().filter(Boolean)); grip.replaceChildren(...handle()); page.replaceChildren(...(tm ? team(tm) : openShift() ? [shift(data.shift)] : main()).filter(Boolean))
    if (!before || (moved && here && panel.size() === 'high')) panel.set(before ? 'half' : undefined); else sky.room(top.offsetHeight, covered) // a team that is opened from the drawer is seen as well
    sky.show(clusters(data), tm ? 'team-' + encodeURIComponent(tm) : openShift() ? 'shift' : null)
  } else {
    if (before) panel.off(locked); if (locked) sky.clear(); top.replaceChildren(); grip.replaceChildren()
    page.replaceChildren(...(locked ? pinBox() : id ? briefing(id) : [el('p.quiet', null, lost ? 'Can\'t reach the computer.' : 'Looking…')]))
  }
  if (moved) { scrollTo(0, 0); page.scrollTop = 0 } else if (at) document.getElementById(at)?.focus({ preventScroll: true }) // drawn again: whoever reads it by voice or keys stays there
}
const ask = async (path, more) => { const r = await fetch(path, { cache: 'no-store', signal: AbortSignal.timeout(8000), ...more }); if (r.status === 401) return null; if (!r.ok) throw new Error(String(r.status)); return r.json() }
const send = (path, x) => ask(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x) })
/** Something from behind the PIN. null: the PIN is needed (again), and the page is shut. */
async function get(path) { const t = tapped; tapped = false; let x; try { x = await ask(path + (t ? '?tapped' : '')) } catch (e) { tapped ||= t; throw e } if (!x && !locked) shut(); return locked ? null : x }
async function look() {
  if (leaving) return leave()
  if (locked) return
  if (Date.now() - touched >= idle) return shut() // also when the computer can't be reached to say so
  try { data = (await get('/data')) || data; idle = data?.idle ?? idle; got = Date.now(); lost = false } catch { lost = true }
  if (locked) data = null; draw()
}
async function showBriefing() {
  const id = open(); draw(); if (locked || !id || brief?.id === id) return
  let b; try { const x = await get('/briefing/' + id); if (!x) return; b = { id, text: x.text } } catch { b = { id, text: null } }
  if (open() === id && !locked) { brief = b; draw() }
}
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (!locked && Date.now() - touched < idle) { tapped = true; touched = Date.now() } })
addEventListener('hashchange', showBriefing)
document.addEventListener('visibilitychange', () => { if (!document.hidden) look() })
setInterval(() => { if (!document.hidden || Date.now() - touched >= idle) look() }, EVERY)
look().then(showBriefing)
