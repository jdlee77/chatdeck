// Chatdeck's own files: where they are, and reading and writing them whole.
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

export const dataHome = (env = process.env) => join(env.HERDR_APP_HOME || join(homedir(), '.config', 'herdr-app'), 'chatdeck-data')
export const readJson = (f, d = null) => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return d } }
/** Written beside it and moved into place, so a reader never sees half a file. */
export const writeJson = (f, v, how) => { const t = f + '.' + process.pid + '.tmp'; writeFileSync(t, JSON.stringify(v, null, 2) + '\n', how); renameSync(t, f) }
