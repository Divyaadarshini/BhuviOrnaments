// Shop analytics — privacy first.
//
// What is stored: only anonymous COUNTERS per day, e.g. "Lakshmi Temple Necklace was viewed by 12
// browsers on 13 Dec". No cookies, no IP addresses, no device or browser details, no names, phone
// numbers or free-text searches, and nothing that links one count to another or to a person.
// "Once per person per day" is decided inside the visitor's own browser, which only sends +1.
//
//   POST /api/track       { e: [[type, key?, n?], …] }  — from the shop (at most 40 events per call)
//   GET  /api/analytics   ?days=30                     — admin only: daily counters + current totals
//
// Event types and where they are counted (hash "a:<day>" per day, hash "a:now" for running totals):
const DAY = {
  visit: () => 'visitors', // a browser opened the shop today (counted once a day)
  view: (k) => `v:${k}`, // product page viewed (once per product per day)
  wish: (k, n) => n > 0 && `wa:${k}`, // added to a wishlist
  cart: (k, n) => n > 0 && `ca:${k}`, // added to a cart
  order: (k) => `o:${k}`, // product included in a "Place order on WhatsApp" / "Order on WhatsApp" tap
  orders: () => 'orders', // WhatsApp order taps
  cat: (k) => `cat:${k}`, // category page viewed (once per category per day)
  search: (k) => `s:${k}`, // a search for a known keyword (category, style or product word)
  wa: () => 'wa', // other WhatsApp chat taps
  ig: () => 'ig', // Instagram taps
  reel: (k) => `r:${k}`, // "Watch the reel" taps
}
const NOW = { wish: (k) => `w:${k}`, cart: (k) => `c:${k}` } // currently in wishlists / carts (+1 / −1)

const ID = /^[a-z0-9-]{1,90}$/ // product ids
const LABEL = /^[A-Za-z0-9 &'-]{1,40}$/ // category names and search keywords
const WORDS = /^[A-Za-z][A-Za-z &'-]{0,29}$/ // search keywords: letters only, so numbers (phones, pincodes) can never be stored
const KEYED = { view: ID, wish: ID, cart: ID, order: ID, reel: ID, cat: LABEL, search: WORDS }
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pingdom|monitor/i

// Day in India (IST) so "today" matches the shop's own day.
export const dayKey = (t = Date.now()) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10)

// Turns the events from one browser into counter increments, ignoring anything unexpected.
export function toOps(events) {
  const day = {}, now = {}
  if (!Array.isArray(events)) return { day, now }
  for (const ev of events.slice(0, 40)) {
    if (!Array.isArray(ev)) continue
    const [t, rawKey, rawN] = ev
    if (!DAY[t]) continue
    const key = KEYED[t] ? String(rawKey ?? '').trim() : ''
    if (KEYED[t] && !KEYED[t].test(key)) continue
    const n = Math.max(-5, Math.min(5, Math.trunc(Number(rawN ?? 1)) || 0)) || 1
    const k = t === 'search' || t === 'cat' ? key.toLowerCase() : key
    const f = DAY[t](k, n)
    if (f) day[f] = (day[f] || 0) + Math.abs(n)
    if (NOW[t]) { const g = NOW[t](k); now[g] = (now[g] || 0) + n }
  }
  return { day, now }
}

export function makeStatsApi(stats, { json, authed }) {
  return {
    async track(req) {
      // Always answer quickly with 204; analytics must never slow down or break the shop.
      if (!stats || BOT.test(req.headers.get('user-agent') || '')) return new Response(null, { status: 204 })
      let body
      try { const t = await req.text(); if (t.length > 8000) return new Response(null, { status: 413 }); body = JSON.parse(t) } catch { return new Response(null, { status: 400 }) }
      const { day, now } = toOps(body?.e)
      if (Object.keys(day).length || Object.keys(now).length) await stats.incr(dayKey(), day, now)
      return new Response(null, { status: 204 })
    },
    async analytics(req) {
      if (!authed(req)) return json({ error: 'Please log in again.' }, 401)
      if (!stats) return json({ configured: false })
      const days = Math.max(1, Math.min(365, Number(new URL(req.url).searchParams.get('days')) || 30))
      const list = Array.from({ length: days }, (_, i) => dayKey(Date.now() - i * 864e5)).reverse()
      const { byDay, now } = await stats.read(list)
      return json({ configured: true, days: list.map((d) => ({ d, c: byDay[d] || {} })), now })
    },
  }
}

// Storage on Vercel: Upstash Redis (Vercel Marketplace → Upstash for Redis, free plan), reached over its
// REST API so no extra package is needed. Returns null when it is not connected (tracking then does nothing).
export function redisStats(env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL, token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) return null
  const pipe = async (cmds) => {
    const r = await fetch(`${url.replace(/\/$/, '')}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds) })
    if (!r.ok) throw new Error(`Analytics storage error ${r.status}`)
    return (await r.json()).map((x) => x.result)
  }
  const obj = (arr) => { const o = {}; for (let i = 0; arr && i < arr.length; i += 2) o[arr[i]] = Number(arr[i + 1]); return o }
  return {
    async incr(day, dayOps, nowOps) {
      const cmds = [
        ...Object.entries(dayOps).map(([f, n]) => ['HINCRBY', `a:${day}`, f, n]),
        ['EXPIRE', `a:${day}`, 400 * 86400], // daily counters are kept for about 13 months
        ...Object.entries(nowOps).map(([f, n]) => ['HINCRBY', 'a:now', f, n]),
      ]
      await pipe(cmds)
    },
    async read(days) {
      const res = await pipe([...days.map((d) => ['HGETALL', `a:${d}`]), ['HGETALL', 'a:now']])
      const byDay = {}
      days.forEach((d, i) => { byDay[d] = obj(res[i]) })
      return { byDay, now: obj(res[days.length]) }
    },
  }
}
