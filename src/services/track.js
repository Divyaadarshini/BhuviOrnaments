// Anonymous shop analytics (see api/_lib/stats.js for what the server keeps).
//
// Privacy:
// • No cookies, no IDs, no personal details. Only "+1 to this counter" is sent.
// • "Once per person per day" is remembered in THIS browser only (localStorage "bo_seen"); it is never sent.
// • Visitors whose browser asks not to be tracked (Do Not Track / Global Privacy Control) are not counted.
// • The admin screen is never counted, and neither is anything else done in a browser that has signed in to
//   admin or opened the team's "don't count me" link (/dont-count-me). That is remembered in THIS browser only (localStorage "bo_owner"),
//   stays after logging out or the login expiring, and is never sent.
const SEEN = 'bo_seen', OWNER = 'bo_owner'
export const markOwner = () => { try { localStorage.setItem(OWNER, '1') } catch {} }
export const unmarkOwner = () => { try { localStorage.removeItem(OWNER) } catch {} }
export const isOwner = () => { try { return localStorage.getItem(OWNER) === '1' } catch { return false } }
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10) // India's day, like the server

const off = () => {
  if (typeof window === 'undefined') return true
  const n = navigator
  return n.doNotTrack === '1' || window.doNotTrack === '1' || n.globalPrivacyControl === true || n.webdriver || location.pathname.startsWith('/admin') || isOwner()
}

let queue = [], timer = null
function flush() {
  clearTimeout(timer); timer = null
  if (!queue.length) return
  const body = JSON.stringify({ e: queue.splice(0, 40) })
  try {
    if (!navigator.sendBeacon?.('/api/track', new Blob([body], { type: 'application/json' })))
      fetch('/api/track', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {})
  } catch {}
  if (queue.length) flush()
}
if (typeof window !== 'undefined') {
  addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush())
}

// Queue one event; events are sent together a few seconds later (or when the page is left).
export function track(type, key, n) {
  if (off()) return
  queue.push(key === undefined ? [type] : n === undefined ? [type, key] : [type, key, n])
  if (queue.length >= 20) flush(); else if (!timer) timer = setTimeout(flush, 4000)
}

// Like track(), but at most once per day in this browser for the same type+key.
export function trackOnce(type, key) {
  if (off()) return
  let s
  try { s = JSON.parse(localStorage.getItem(SEEN)) } catch {}
  if (!s || s.d !== today()) s = { d: today(), k: [] }
  const id = `${type}:${key ?? ''}`
  if (s.k.includes(id)) return
  s.k.push(id)
  try { localStorage.setItem(SEEN, JSON.stringify(s)) } catch {}
  track(type, key)
}

// WhatsApp / Instagram taps anywhere on the site (links to wa.me, ig.me or instagram.com).
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]')
    if (!a || a.dataset.track === 'off') return
    const h = a.getAttribute('href')
    if (/^https:\/\/wa\.me\//.test(h)) track('wa')
    else if (/^https:\/\/(ig\.me|www\.instagram\.com)\//.test(h)) track('ig')
  }, true)
}
