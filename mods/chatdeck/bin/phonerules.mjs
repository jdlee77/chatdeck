// The rules of the phone page's lock, in one place: the lock (phonelock.mjs) keeps them, the window (lib/phone.js) tells them. PURE.
const MIN = 60000
/** The digits of a PIN; the wrong ones in a row before a wait, and how long that is; the wrong ones in a day before the page switches itself off; how long someone stays signed in without a tap, and at most; the longest answer that can be typed. */
export const RULES = { digits: 6, inRow: 5, wait: 15 * MIN, perDay: 15, idle: 15 * MIN, longest: 720 * MIN, answer: 1000 }
/** What the phone may do, chosen in the window on the computer. The first one holds until something else is chosen there. */
export const LEVELS = ['status', 'read', 'answer']
export const levelOf = (x) => (LEVELS.includes(x) ? x : LEVELS[0])
