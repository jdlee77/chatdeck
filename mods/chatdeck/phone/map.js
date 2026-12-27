// The map of a team in the browser. Where everything goes and what each line means is /teammap.mjs, the same as in Chatdeck; this only draws it.
import { DARK, statusWord, statusColor } from '/looks.mjs'
import { LEAD, HELPER, placeTeam, tieTeam, toneColor } from '/teammap.mjs'

const box = (e, x, y, w, h) => { Object.assign(e.style, { left: Math.round(x) + 'px', top: Math.round(y) + 'px', width: Math.round(w) + 'px', height: Math.round(h) + 'px' }); return e }
/** team: { name, members: [{ name, role, life, status, parent }], ties }, as bin/phoneview.mjs picks it. el: page.js's. W: how wide it may be. */
export function teamMap(el, team, W) {
  const ms = team.members.map((m) => ({ ...m, address: m.name })), H = Math.min(620, 320 + 26 * Math.max(0, ms.length - 4)), part = Math.min(56, W * 0.14)
  const help = { w: part, h: 13 }, at = placeTeam(ms, W, H, { half: { w: part, h: 15 }, help, L: Math.min(84, W * 0.24) })
  const NS = document.getElementById('pen').namespaceURI, svg = document.createElementNS(NS, 'svg'), over = []
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('aria-hidden', 'true')
  for (const l of tieTeam(ms, at, team.ties, new Map(), true)) {
    const p = document.createElementNS(NS, 'path'), put = { d: 'M' + l.from + (l.bend ? ' Q' + l.bend + ' ' : ' L') + l.to, stroke: toneColor(DARK, l.tone), 'stroke-width': l.width, fill: 'none', ...(l.dashed ? { 'stroke-dasharray': '5 4' } : {}) }
    for (const [k, v] of Object.entries(put)) p.setAttribute(k, v)
    svg.append(p); if (l.label) over.push(box(el('span.tie', { color: l.toneOfLabel ? toneColor(DARK, l.toneOfLabel) : DARK.muted }, l.label), l.spot.x, l.spot.y, l.spot.w, l.spot.h))
  }
  for (const m of ms) {
    const [x, y] = at.pos.get(m.name), c = statusColor(DARK, m.status), lead = m === at.lead, helper = at.helpers.includes(m), w = lead ? at.L : helper ? 2 * help.w : 2 * at.half.w, h = lead ? at.L : helper ? 2 * help.h : 2 * at.half.h
    const e = box(el(lead ? 'div.node.lead' : helper ? 'div.node.helper' : 'div.node', null, el('span.dot'), el('span.who', null, m.name), lead && el('span.state', { color: c }, statusWord(m.status))), x - w / 2, y - h / 2, w, h)
    e.firstChild.style.background = c; if (lead) e.style.borderColor = LEAD; if (helper) e.style.borderColor = HELPER
    over.push(e)
  }
  // The list under the map says the same in words, so a screen reader skips the picture.
  const e = el('div.map', null, svg, over); e.setAttribute('aria-hidden', 'true'); e.style.height = H + 'px'; return e
}
