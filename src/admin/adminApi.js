// Admin "API" layer: talks to the /api routes (Vercel functions in production, the Vite dev plugin locally).
// Every save goes live straight away; there is no separate publish step.
const TOK = 'bo_tok'
const blank = { settings: { wa: '', cats: [] }, products: [], coupons: {}, offers: [] }
const norm = (d) => ({ ...blank, ...d, offers: d.offers || [], coupons: d.coupons || {} })
const token = () => sessionStorage.getItem(TOK) || ''
const auth = () => ({ Authorization: `Bearer ${token()}` })

export class ApiError extends Error { constructor(msg, status) { super(msg); this.status = status } }
async function call(url, opts) {
  let r
  try { r = await fetch(url, opts) } catch { throw new ApiError('No internet connection. Your change was not saved.', 0) }
  const body = await r.json().catch(() => ({}))
  if (r.status === 401) sessionStorage.removeItem(TOK)
  if (!r.ok) throw new ApiError(body.error || (r.status === 404 ? 'The admin server is not available here.' : `Request failed (${r.status})`), r.status)
  return body
}

export const adminApi = {
  async login(password) {
    const { token } = await call('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
    sessionStorage.setItem(TOK, token)
  },
  logout: () => sessionStorage.removeItem(TOK),
  isAuthed: () => Number(token().split('.')[0]) > Date.now(),

  // → { data, version }. Before the first save on Vercel there is no live copy yet, so the bundled
  // catalog.json is the starting point (version null).
  async load() {
    const r = await fetch('/api/catalog?fresh=1', { cache: 'no-store' }).catch(() => null)
    if (r?.ok) return { data: norm(await r.json()), version: r.headers.get('X-Catalog-Version') }
    const f = await fetch('/catalog.json', { cache: 'no-cache' })
    return { data: norm(await f.json()), version: null }
  },
  // → new version
  async save(data, version) {
    const { version: v } = await call('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth(), ...(version ? { 'X-Catalog-Version': version } : {}) }, body: JSON.stringify(data) })
    return v
  },
  // JPEG blob → public URL of the stored photo
  async upload(blob, name) {
    const { src } = await call(`/api/upload?name=${encodeURIComponent(name || 'product')}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', ...auth() }, body: blob })
    return src
  },
  // Instagram import. No ids: what would change (saves nothing). With ids: import those posts, live straight away.
  instagram: (ids) => call('/api/instagram', { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth() }, body: JSON.stringify(ids ? { ids } : {}) }),
  // anonymous shop analytics for the last `days` days → { configured, days: [{ d, c }], now }
  analytics: (days) => call(`/api/analytics?days=${days}`, { headers: auth(), cache: 'no-store' }),
  download(d) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })); a.download = 'catalog.json'; a.click() },
}
