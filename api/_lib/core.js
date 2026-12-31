// Shared server logic for the admin API. Files and folders starting with "_" inside /api are not
// turned into routes by Vercel, so this module is only imported by the route files next to it
// (and by the Vite dev server, which serves the same routes locally — see scripts/dev-api-plugin.js).
//
//   GET  /api/catalog            live catalogue (?fresh=1 skips caches and returns its version for the admin)
//   POST /api/login              { password } → { token }   (password = ADMIN_PASSWORD environment variable)
//   POST /api/save               whole catalogue as JSON, needs the token; refuses if someone saved in between
//   POST /api/upload?name=…      one JPEG photo, needs the token → { src }
//   POST /api/instagram          needs the token; {} → what an import would do, { ids } → import those posts
//                               (needs IG_PAGE_TOKEN and IG_USER_ID, see instagram.js)
//   POST /api/track, GET /api/analytics   anonymous shop analytics (see stats.js)
import crypto from 'node:crypto'
import { makeStatsApi } from './stats.js'
import { ImportError, runImport } from './instagram.js'

const TOKEN_HOURS = 12
const MAX_CATALOG = 3 * 1024 * 1024
const MAX_IMAGE = 4 * 1024 * 1024 // Vercel functions accept bodies up to 4.5 MB; the admin resizes photos well below this

export class Conflict extends Error {}

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } })
const sign = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('base64url')
const sameText = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest())
export const slug = (s) => String(s || 'photo').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'photo'

// `stats` (optional) stores the anonymous analytics counters; without it tracking quietly does nothing.
export function makeApi(store, env, stats = null) {
  const secret = () => env.ADMIN_PASSWORD
  const authed = (req) => {
    const [exp, sig] = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').split('.')
    if (!secret() || !exp || !sig || Number(exp) < Date.now()) return false
    return sameText(sig, sign(secret(), `bhuvi-admin:${exp}`))
  }
  const readBody = async (req, max) => {
    const buf = Buffer.from(await req.arrayBuffer())
    if (buf.length > max) throw Object.assign(new Error('Too large'), { status: 413 })
    return buf
  }

  return {
    ...makeStatsApi(stats, { json, authed }),

    async catalog(req) {
      const fresh = new URL(req.url).searchParams.has('fresh')
      const c = await store.getCatalog()
      if (!c) return json({ error: 'No live catalogue yet' }, 404)
      // Vercel's edge keeps a copy for up to 20 s (CDN-Cache-Control); browsers always ask again
      // (no-cache), so a change from the admin reaches customers within about 20 seconds.
      const cache = fresh ? { 'Cache-Control': 'no-store' } : { 'Cache-Control': 'no-cache', 'CDN-Cache-Control': 'max-age=20, stale-while-revalidate=60' }
      return new Response(c.text, { headers: { 'Content-Type': 'application/json', 'X-Catalog-Version': c.etag, ...cache } })
    },

    async login(req) {
      if (!secret()) return json({ error: 'ADMIN_PASSWORD is not set on the server.' }, 500)
      const { password = '' } = await req.json().catch(() => ({}))
      if (!sameText(password, secret())) {
        await new Promise((r) => setTimeout(r, 600)) // slow down guessing
        return json({ error: 'Wrong passcode.' }, 401)
      }
      const exp = String(Date.now() + TOKEN_HOURS * 3600e3)
      return json({ token: `${exp}.${sign(secret(), `bhuvi-admin:${exp}`)}` })
    },

    async save(req) {
      if (!authed(req)) return json({ error: 'Please log in again.' }, 401)
      let data
      try { data = JSON.parse((await readBody(req, MAX_CATALOG)).toString('utf8')) } catch (e) { return json({ error: e.status ? 'Catalogue too large' : 'Not valid JSON' }, e.status || 400) }
      if (!data || !Array.isArray(data.products) || typeof data.settings !== 'object') return json({ error: 'That does not look like a catalogue.' }, 400)
      try {
        const etag = await store.putCatalog(JSON.stringify(data, null, 2) + '\n', req.headers.get('x-catalog-version') || null)
        return json({ ok: true, version: etag })
      } catch (e) {
        if (e instanceof Conflict) return json({ error: 'The catalogue was changed somewhere else (another device or the Instagram import). Reload to get the latest, then redo your change.' }, 409)
        throw e
      }
    },

    async upload(req) {
      if (!authed(req)) return json({ error: 'Please log in again.' }, 401)
      if (req.headers.get('content-type') !== 'image/jpeg') return json({ error: 'Send a JPEG image' }, 415)
      let buf
      try { buf = await readBody(req, MAX_IMAGE) } catch { return json({ error: 'Photo is too large' }, 413) }
      if (buf[0] !== 0xff || buf[1] !== 0xd8) return json({ error: 'Not a JPEG image' }, 400)
      const src = await store.putImage(slug(new URL(req.url).searchParams.get('name')), buf)
      return json({ src })
    },

    async instagram(req) {
      if (!authed(req)) return json({ error: 'Please log in again.' }, 401)
      const { ids = null } = await req.json().catch(() => ({}))
      if (ids && !(Array.isArray(ids) && ids.length && ids.every((x) => typeof x === 'string'))) return json({ error: 'Tick at least one item to import.' }, 400)
      try { return json(await runImport(store, env, ids)) } catch (e) {
        if (e instanceof ImportError) return json({ error: e.message }, e.status)
        if (e instanceof Conflict) return json({ error: 'Someone changed the catalogue while the import was running, so nothing was imported. Check Instagram again.' }, 409)
        throw e
      }
    },
  }
}

// Wraps a handler so unexpected errors come back as JSON instead of an HTML error page.
export const safe = (fn) => async (req) => {
  try { return await fn(req) } catch (e) { console.error(e); return json({ error: 'Server error: ' + (e.message || e) }, 500) }
}
