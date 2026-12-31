// Vite dev-server plugin: serves the same /api routes as Vercel (api/_lib/core.js) while you run
// `npm run dev`, but stores everything on this computer instead of Vercel Blob:
//   catalogue → public/catalog.json      photos → public/images/products/
// ADMIN_PASSWORD and the IG_ settings for the Instagram import are read from .env.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { loadEnv } from 'vite'
import { Conflict, makeApi, safe } from '../api/_lib/core.js'

function fileStore(root) {
  const catalog = path.join(root, 'public/catalog.json'), dir = path.join(root, 'public/images/products')
  const tag = (t) => crypto.createHash('sha1').update(t).digest('hex')
  return {
    async getCatalog() { if (!fs.existsSync(catalog)) return null; const text = fs.readFileSync(catalog, 'utf8'); return { text, etag: tag(text) } },
    async putCatalog(text, etag) {
      const cur = fs.existsSync(catalog) ? tag(fs.readFileSync(catalog, 'utf8')) : null
      if (cur !== etag) throw new Conflict()
      fs.writeFileSync(catalog, text)
      return tag(text)
    },
    async putImage(name, buf) {
      fs.mkdirSync(dir, { recursive: true })
      let file = `${name}.jpg`
      for (let n = 2; fs.existsSync(path.join(dir, file)); n++) file = `${name}-${n}.jpg`
      fs.writeFileSync(path.join(dir, file), buf)
      return `/images/products/${file}`
    },
  }
}

// Analytics while developing: counters kept in .analytics.local.json (not committed).
function fileStats(root) {
  const file = path.join(root, '.analytics.local.json')
  const load = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return { days: {}, now: {} } } }
  return {
    async incr(day, dayOps, nowOps) {
      const db = load(), d = (db.days[day] ||= {})
      for (const [f, n] of Object.entries(dayOps)) d[f] = (d[f] || 0) + n
      for (const [f, n] of Object.entries(nowOps)) db.now[f] = (db.now[f] || 0) + n
      fs.writeFileSync(file, JSON.stringify(db))
    },
    async read(days) { const db = load(); return { byDay: Object.fromEntries(days.map((d) => [d, db.days[d] || {}])), now: db.now } },
  }
}

const ROUTES = { '/api/catalog': ['GET', 'catalog'], '/api/login': ['POST', 'login'], '/api/save': ['POST', 'save'], '/api/upload': ['POST', 'upload'], '/api/instagram': ['POST', 'instagram'], '/api/track': ['POST', 'track'], '/api/analytics': ['GET', 'analytics'] }

export default function devApi() {
  return {
    name: 'bhuvi-dev-api',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root
      const { ADMIN_PASSWORD, IG_PAGE_TOKEN, IG_ACCESS_TOKEN, IG_USER_ID } = loadEnv(server.config.mode, root, '')
      const api = makeApi(fileStore(root), { ADMIN_PASSWORD, IG_PAGE_TOKEN, IG_ACCESS_TOKEN, IG_USER_ID }, fileStats(root))
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://localhost'), route = ROUTES[url.pathname]
        if (!route) return next()
        if (req.method !== route[0]) { res.statusCode = 405; return res.end() }
        const chunks = []
        for await (const c of req) chunks.push(c)
        const request = new Request(url, { method: req.method, headers: req.headers, body: req.method === 'GET' ? undefined : Buffer.concat(chunks) })
        const r = await safe(api[route[1]])(request)
        res.statusCode = r.status
        r.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(Buffer.from(await r.arrayBuffer()))
      })
    },
  }
}
