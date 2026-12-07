// Vite dev-server plugin: serves the same /api routes as Vercel (api/_lib/core.js) while you run
// `npm run dev`, but stores everything on this computer instead of Vercel Blob:
//   catalogue → public/catalog.json      photos → public/images/products/
// ADMIN_PASSWORD is read from .env.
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

const ROUTES = { '/api/catalog': ['GET', 'catalog'], '/api/login': ['POST', 'login'], '/api/save': ['POST', 'save'], '/api/upload': ['POST', 'upload'] }

export default function devApi() {
  return {
    name: 'bhuvi-dev-api',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root
      const api = makeApi(fileStore(root), { ADMIN_PASSWORD: loadEnv(server.config.mode, root, '').ADMIN_PASSWORD })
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
