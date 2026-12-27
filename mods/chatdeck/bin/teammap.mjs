// Where everything goes on the map of a team, worked out in one place: read by Coordination's graph (lib/coord.js), Night View (lib/nightview.js), both
// through lib/map.js, and, as it is, by the phone page in a browser (phone/map.js). PURE: it imports nothing and draws nothing.

export const LINE = '#4a5058', LEAD = '#4c3f7a', HELPER = '#4a4f57', DIRECT = '#5eead4', VIA = '#c4b5fd' // a quiet line, the lead's ring, a helper, messages between two members, and those by way of the lead

// ---- places ----
export const onEllipse = (cx, cy, rx, ry, a) => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]
export const boxAt = ([x, y], hw, hh) => ({ x: x - hw, y: y - hh, w: hw * 2, h: hh * 2 })
export const hits = (r, q, gap) => r.x < q.x + q.w + gap && q.x < r.x + r.w + gap && r.y < q.y + q.h + gap && q.y < r.y + r.h + gap
/** The point at u (0 to 1) of a line; bend: the point a curved one leans to. */
const along = (a, b, bend, u) => [0, 1].map((i) => (bend ? (1 - u) * (1 - u) * a[i] + 2 * (1 - u) * u * bend[i] + u * u * b[i] : a[i] + (b[i] - a[i]) * u))
/** Where a count goes on its line: the first spot from the middle outward that is clear of every box, else the one that covers least. k: how much bigger than its base size it is drawn. */
export function clearSpot(a, b, bend, label, boxes, k = 1) {
  const w = Math.max(24, label.length * 6.8 + 16) * k, h = 22 * k, cover = (r, q) => Math.max(0, Math.min(r.x + r.w, q.x + q.w) - Math.max(r.x, q.x)) * Math.max(0, Math.min(r.y + r.h, q.y + q.h) - Math.max(r.y, q.y))
  let spot = null, least = Infinity
  for (const u of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.2, 0.8]) {
    const [x, y] = along(a, b, bend, u), r = { x: x - w / 2, y: y - h / 2, w, h }
    if (!boxes.some((q) => hits(r, q, 5))) return r
    const o = boxes.reduce((s, q) => s + cover(r, q), 0)
    if (o < least) { least = o; spot = r }
  }
  return spot
}
/** More messages, a thicker line. */
export const lineWidth = (n, base = 1) => base + Math.min(6, n * 0.45)

// ---- a team ----
/**
 * Places a team in a picture of W by H: the lead in the middle, workers around it, helpers out past the one they help.
 * ms: [{ name, role, life, address, parent }]. In a small picture workers are pills (compact). Every node stays inside, and where helpers would land on
 * another node they move around the ring. sizes: other sizes than Coordination's, for a phone: { half, help, L }. { lead, workers, helpers, compact, half, L, pos: Map name -> [x, y],
 * boxes }; half: half a worker's size, help: half a helper's, L: the lead's.
 */
export function placeTeam(ms, W, H, sizes = {}) {
  const cx = W / 2, cy = H / 2, lead = ms.find((m) => m.role === 'lead')
  const workers = ms.filter((m) => m.role !== 'lead' && m.role !== 'helper' && m.life !== 'short' && (!lead || m.parent === lead.address || !ms.some((p) => p.address === m.parent && p.role !== 'lead')))
  const helpers = ms.filter((m) => !workers.includes(m) && m !== lead)
  const compact = W < 600 || H < 440, { half = compact ? { w: 56, h: 15 } : { w: 80, h: 22 }, help = { w: 66, h: 14 }, L = compact ? 84 : 112 } = sizes
  // An ellipse that uses the width and the height (not a circle sized by the smaller of the two).
  const Rx = Math.max(L / 2 + half.w * 0.6, Math.min(W / 2 - half.w - 14, 300)), Ry = Math.max(L / 2 + half.h + 14, Math.min(H / 2 - half.h - 30, 280))
  const R2x = Math.min(W / 2 - help.w - 2, Rx + 150), R2y = Math.min(H / 2 - help.h - 8, Ry + 90)
  const inside = ([x, y], hw = half.w, hh = half.h) => [Math.max(hw + 6, Math.min(W - hw - 6, x)), Math.max(hh + 6, Math.min(H - hh - 6, y))]
  const boxOf = (m, p) => (m?.role === 'lead' ? boxAt(p, L / 2, L / 2) : helpers.includes(m) ? boxAt(p, help.w, help.h) : boxAt(p, half.w, half.h + 2))
  const pos = new Map()
  if (lead) pos.set(lead.name, [cx, cy])
  workers.forEach((w, i) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, workers.length) + Math.PI / 4; pos.set(w.name, inside(onEllipse(cx, cy, Rx, Ry, a))) })
  helpers.forEach((h, i) => {
    const parent = ms.find((m) => m.address === h.parent), pp = parent && pos.get(parent.name)
    const base = pp ? Math.atan2((pp[1] - cy) / Ry, (pp[0] - cx) / Rx) : (2 * Math.PI * i) / Math.max(1, helpers.length)
    const taken = [...pos.entries()].map(([n, p]) => boxOf(ms.find((q) => q.name === n), p))
    let spot = null
    for (const d of [i % 2 ? 0.25 : -0.25, i % 2 ? -0.25 : 0.25, 0.55, -0.55, 0.9, -0.9, 1.3, -1.3, 1.8, -1.8, 2.4, -2.4, Math.PI]) {
      const p = inside(onEllipse(cx, cy, R2x, R2y, base + d), help.w, help.h)
      if (!spot) spot = p
      if (!taken.some((b) => hits(boxAt(p, help.w, help.h), b, 6))) { spot = p; break }
    }
    pos.set(h.name, spot)
  })
  return { lead, workers, helpers, compact, half, L, pos, boxes: ms.map((m) => boxOf(m, pos.get(m.name) ?? [cx, cy])) }
}
const same = (x, a, b) => (x.a === a && x.b === b) || (x.a === b && x.b === a)
/** How many messages went between each two members, from the team's log: [{ a, b, n, direct, via, recent }]. recent: in the last 5 minutes. */
export function countMessages(log, now = Date.now()) {
  const by = new Map()
  for (const e of log) {
    if (e.kind !== 'msg' && e.kind !== 'reuse') continue
    if (e.from === 'you' || e.to === 'you' || e.from === e.to) continue // a member messaging itself is no line and no count (older logs have such entries)
    const k = [e.from, e.to].sort().join('|'), x = by.get(k) || { a: e.from, b: e.to, n: 0, direct: 0, via: 0, recent: 0 }
    x.n++
    if (e.route?.choice === 'direct' && e.from !== 'lead' && e.to !== 'lead') x.direct++
    if (e.route?.choice === 'lead' || e.route?.choice === 'unsure') x.via++
    if (now - Date.parse(e.t) < 5 * 60000) x.recent++
    by.set(k, x)
  }
  return [...by.values()]
}
/**
 * The lines between members: the lead to every worker, a member to its helpers, then any pair that messaged directly. map: from placeTeam; counts: from countMessages.
 * subs: Map "a|b" -> what else ties two members (a subtask). [{ a, b, from, to, c, bend, width, dashed, tone, label, spot }]; tone: 'helper', 'direct', 'via', 'recent' or 'line';
 * label: what is said on the line, at spot, or null. short: only the number, where there is little room.
 */
export function tieTeam(ms, map, counts, subs = new Map(), short = false) {
  const { lead, workers, helpers, pos } = map, lines = [], boxes = [...map.boxes]
  if (lead) for (const w of workers) lines.push({ a: lead.name, b: w.name })
  for (const h of helpers) { const p = ms.find((m) => m.address === h.parent); if (p) lines.push({ a: p.name, b: h.name, helper: true }) }
  for (const key of subs.keys()) { const [a, b] = key.split('|'); if (!lines.some((l) => same(l, a, b))) lines.push({ a, b, curve: true, sub: true }) }
  for (const c of counts) if (!lines.some((l) => same(l, c.a, c.b)) && pos.has(c.a) && pos.has(c.b)) lines.push({ a: c.a, b: c.b, curve: true })
  return lines.flatMap((l) => {
    const from = pos.get(l.a), to = pos.get(l.b); if (!from || !to) return []
    const c = counts.find((x) => same(x, l.a, l.b)), n = c?.n ?? 0, thin = Boolean(l.helper || l.sub), byLead = Boolean(l.curve && c?.via && !c?.direct)
    const bend = l.curve ? [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - 60] : null, sub = (subs.get(l.a + '|' + l.b) || subs.get(l.b + '|' + l.a) || []).join(', ')
    const said = n > 0 ? (short ? String(n) : c.direct && l.curve && !l.sub ? c.direct + ' direct' : c.via && l.curve && !l.sub ? c.via + ' via lead' : String(n)) : '', label = [said, sub].filter(Boolean).join(' · ') || null
    const spot = label && clearSpot(from, to, bend, label, boxes); if (spot) boxes.push(spot)
    return [{ ...l, from, to, c, sub, bend, width: thin ? 1 : lineWidth(n), dashed: thin || byLead, tone: thin ? 'helper' : byLead ? 'via' : l.curve ? 'direct' : c?.recent ? 'recent' : 'line', toneOfLabel: l.curve && c && !l.sub ? (c.direct ? 'direct' : 'via') : null, label, spot }]
  })
}
/** The colour of a tone. t: a theme with Herdr's names. */
export const toneColor = (t, tone) => ({ helper: HELPER, direct: DIRECT, via: VIA, recent: t.accent })[tone] ?? LINE
