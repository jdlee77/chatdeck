// The account's usage limits as the conversations' status bars last told them. They are the account's, not one conversation's: each window (5-hour, weekly) comes from the newest report that has it.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Every report in the folder: [{ at, rate_limits }]. */
export function limitReports(dir) {
  let names = []; try { names = readdirSync(dir) } catch {}
  return names.filter((n) => n.endsWith('.json')).flatMap((n) => { try { const j = JSON.parse(readFileSync(join(dir, n), 'utf8')); return j.rate_limits && j.at ? [{ at: j.at, rate_limits: j.rate_limits }] : [] } catch { return [] } })
}
/** { at, rate_limits }, or null when nothing was reported yet. A window in it may have been reset since. */
export function newestLimits(dir) {
  const w = {}; let at = null
  for (const j of limitReports(dir)) {
    for (const [k, v] of Object.entries(j.rate_limits)) if (v && (!w[k] || j.at > w[k].at)) w[k] = { at: j.at, v }
    if (!at || j.at > at) at = j.at
  }
  return at ? { at, rate_limits: Object.fromEntries(Object.entries(w).map(([k, x]) => [k, x.v])) } : null
}
