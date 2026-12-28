// The box under a conversation to write to its agent: the list that opens with "/", and what is said before something is sent that may do harm. The
// computer decides what needs a warning (bin/phonesend.mjs). What is typed for each agent stays in this page's memory only.
import { el } from '/el.js'
import { slider } from '/slide.js'
import { matching, typing } from '/slash.mjs'
import { RULES } from '/phonerules.mjs'

const WARN = { worker: (x) => x.name + ' isn\'t the lead. The lead doesn\'t know what you write here, so the two can work against each other.',
  power: () => 'This reads like it lets something out, in or away: push, merge, release, install or delete. The agent may do it right away, and some of that can\'t be taken back.' }
const WENT = { gone: 'This conversation isn\'t there any more.', unfit: 'That is too long to send.', off: 'Writing is switched off on the computer.', closed: 'Not sent: Chatdeck on the computer didn\'t take it. Try again.', unsure: 'It isn\'t certain that this arrived. Look at the conversation before you send it again.' }
/** box: where it is drawn. send(to, { text, seen }) and commands(to) ask the computer; null: the page is shut. sent(): something was sent. lead(to): goes to the lead of that agent's team and gives its key, or null. */
export function writer(box, { send, commands, sent, lead }) {
  let to = null, all = new Map() // for each agent: { text, seen: the warnings that were said, warn: what is being said now, busy, why, list }
  const my = (key = to.key) => { if (!all.has(key)) all.set(key, { text: '', seen: new Set(), warn: null, busy: false, why: null, list: null }); return all.get(key) }
  const field = el('textarea', { id: 'say', rows: 1, maxLength: RULES.message, enterKeyHint: 'enter', autocomplete: 'off' }), go = el('button.go.main', { type: 'button', id: 'say-send', onclick: () => post() }, 'Send'), rows = el('div.commands', { hidden: true }), note = el('p.warn', { role: 'alert' })
  const grow = () => { field.style.height = 'auto'; field.style.height = Math.min(field.scrollHeight + 2, 132) + 'px' }
  field.addEventListener('input', () => { const m = my(); m.text = field.value; m.why = null; paint() })
  async function look(m, who) { m.list = { rows: [], note: 'Asking for the commands…' }; let r; try { r = await commands(who) } catch {} if (!r) { m.list = null; return } m.list = r.ok ? { rows: r.rows } : { rows: [], note: r.why }; if (to === who) paint() }
  function pick(c) { const m = my(); m.text = c.text ?? c.name + ' '; field.value = m.text; paint(); field.focus() }
  /** What changes while typing; the box itself stays, or the keyboard would close. */
  function paint() {
    const m = my(), open = typing(m.text); if (open && !m.list) look(m, to)
    const found = open ? matching(m.list.rows, m.text) : []
    rows.hidden = !open || !(found.length || m.list.note); rows.replaceChildren(...found.map((c) => el('button.command', { type: 'button', onclick: () => pick(c) }, el('b', null, c.name), c.hint && el('span.quiet', null, ' ' + c.hint), el('div.quiet', null, c.what))), ...(open && m.list.note ? [el('p.quiet', null, m.list.note)] : []))
    note.textContent = m.why ? WENT[m.why] ?? WENT.unsure : ''; note.hidden = !m.why
    go.disabled = m.busy || !m.text.trim(); go.textContent = m.busy ? 'Sending…' : 'Send'; field.readOnly = m.busy; grow()
  }
  function draw() {
    box.hidden = !to; if (!to) return box.replaceChildren()
    const m = my(); if (!m.warn) { field.value = m.text; field.placeholder = 'Write, or / for skills'; field.ariaLabel = 'Write to ' + to.name; box.replaceChildren(rows, note, el('div.say', null, field, go)); return paint() }
    const yes = () => { for (const w of m.warn) m.seen.add(w); m.warn = null; draw(); post() }
    box.replaceChildren(el('blockquote', null, m.text), ...m.warn.map((w) => el('p.warn', { role: 'alert' }, WARN[w](to))),
      m.warn.includes('power') ? slider('Slide to send', yes) : el('button.go.wide.main', { type: 'button', id: 'say-yes', onclick: yes }, 'Send to ' + to.name + ' anyway'),
      ...(m.warn.includes('worker') ? [el('button.go.wide', { type: 'button', id: 'say-lead', onclick: () => { const key = lead(to); if (!key) return; const l = my(key); l.text = [l.text, m.text].filter(Boolean).join('\n'); m.warn = null; m.text = '' } }, 'Write to the lead instead')] : []),
      el('button.go.wide', { type: 'button', id: 'say-change', onclick: () => { m.warn = null; draw(); field.focus() } }, 'Change it'))
  }
  async function post() {
    const who = to, m = my(), text = m.text.trim(); if (m.busy || !text) return; m.busy = true; m.why = null; paint()
    let r; try { r = await send(who, { text, seen: [...m.seen] }) } catch { r = { why: 'unsure' } }
    if (!r || all.get(who.key) !== m) return // shut meanwhile
    m.busy = false; if (r.why === 'warn') m.warn = r.warn; else { m.seen.delete('power'); if (r.ok) m.text = ''; else m.why = r.why ?? 'unsure' } // 'power' is said for every message, 'worker' once
    if (to?.key === who.key) draw(); if (r.ok) sent()
  }
  return {
    /** Whose box it is: { key, team, who, name }, or null for none. */
    to(x) { if (x?.key === to?.key) return; to = x; draw() },
    /** Nothing of what was typed stays. */
    clear() { all = new Map(); to = null; draw() },
  }
}
