// What happens between opening a team's question and its answer being sent: pick or type, look at it once more, the PIN when it is the first one, send.
// It draws nothing and knows no addresses: page.js shows what it says.
/** q: the question from /data. again(pin) and send(given) ask the computer; changed(): show it again. */
export function answering(q, { mayType, passed, again, send, changed }) {
  let picks = new Set(), own = false, text = '', step = 'pick', why = null
  const typed = () => text.trim(), fits = () => (own ? typed() !== '' : q.many || picks.size === 1), go = (s, w = null) => { step = s; why = w; changed() }
  const names = () => [...picks].sort((a, b) => a - b).map((n) => q.options[n - 1].name)
  return {
    q, mayType,
    /** pick, check, busy, sent, or over: what can't be sent any more. why: what went wrong. */
    now: () => ({ step, why, picks, own, text, fits: fits(), pin: !passed(), words: own ? [typed()] : names().length ? names() : ['None of them'] }),
    pick(n) { own = false; if (q.many) { if (!picks.delete(n)) picks.add(n) } else picks = new Set([n]); go('pick') },
    write() { own = true; picks = new Set(); go('pick') },
    /** While typing. Nothing is drawn again, so the cursor stays. Whether it can be sent. */
    type(x) { text = x; return fits() },
    check() { if (fits()) go('check') }, back() { go('pick') },
    /** The question isn't among the open ones any more. */
    gone() { if (step === 'pick' || step === 'check') go('over', { why: 'gone' }) },
    async send(pin) {
      if (step !== 'check') return; go('busy')
      let r; try { r = passed() ? { ok: true } : await again(pin); if (r?.ok) r = await send(own ? { text: typed() } : { picks: [...picks] }) } catch { r = { why: 'unsure' } }
      if (!r) return // the page is shut
      if (r.ok) go('sent'); else go(['gone', 'unsure'].includes(r.why) || (r.why === 'desk' && !own) ? 'over' : r.why === 'desk' || r.why === 'unfit' ? 'pick' : 'check', r)
    },
  }
}
