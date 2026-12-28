// What the person decided, as it holds now. Apart from teamkit.mjs, so that the watchdog need not load the rules.
import { readJson, teamFile, boardOf } from './teamkit.mjs'
import { endedTurned } from './gaterules.mjs'

/** The team's decisions: an "allow ... until T12" is a forbid once T12 is done, archived or gone. The board is read only when a decision names a task. */
export function decisionsOf(id) {
  const all = readJson(teamFile(id, 'decisions.json'), []); if (!Array.isArray(all)) return []
  let open
  return endedTurned(all, (t) => (open ??= new Set(boardOf(id).tasks.filter((x) => x.status !== 'done').map((x) => x.id))).has(t))
}
