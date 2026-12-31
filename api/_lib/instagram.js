// Turns Instagram posts into products. Used by scripts/import-instagram.mjs (run on a computer) and by
// POST /api/instagram (the "Import from Instagram" button in the admin), so both follow the same rules.
import { readFile } from 'node:fs/promises'

export const API = 'https://graph.facebook.com/v21.0'
const DEFAULT_STOCK = 10
const NEW_DAYS = 14

export async function graph(url, token) {
  const r = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  const j = await r.json()
  if (j.error) throw new Error(`Instagram API: ${j.error.message}`)
  return j
}

// Every post of the account, newest first.
export async function listMedia(token, userId) {
  const fields = 'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}'
  let url = `${API}/${userId}/media?limit=50&fields=${fields}`
  const all = []
  while (url) {
    const j = await graph(url, token)
    all.push(...j.data)
    url = j.paging?.next ? j.paging.next.replace(/access_token=[^&]+&?/, '') : null
  }
  return all
}
export const coverUrl = (post) => post.thumbnail_url || post.media_url || post.children?.data?.[0]?.media_url

// ---- caption parsing ----
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu
export function parsePrice(caption = '') {
  const re = /(🏷️|🏷|🔖)?\s*(₹|Rs\.?)?\s*(\d[\d,]{1,5})/g
  const found = []
  let m
  while ((m = re.exec(caption))) {
    if (!m[1] && !m[2]) continue
    const before = caption.slice(Math.max(0, m.index - 14), m.index).toLowerCase()
    if (/above|over|under|whatsapp/.test(before)) continue
    const n = Number(m[3].replace(/,/g, ''))
    if (n >= 50 && n <= 20000) found.push({ n, tagged: !!m[1] })
  }
  return (found.find((f) => f.tagged) || found[0])?.n ?? null
}
const isSoldOut = (c = '') => /sold\s*out|out\s*of\s*stock/i.test(c)
const NOISE = /₹|\bRs\.?\s*\d|DM us|WhatsApp|Shipping|Sold\s*out|Limited Stock|🏷|🔖|📩|💌|📱|🚚/i
function description(caption = '') {
  const lines = caption.replace(/#\S+/g, '').split('\n').map((s) => s.replace(EMOJI, '').trim()).filter((s) => s && !NOISE.test(s))
  // Drop headline lines at the top ("Pretty Star Bugadis!"); the product name already says that.
  while (lines.length > 1 && lines[0].length < 70 && !/\.$/.test(lines[0])) lines.shift()
  const parts = lines.join('\n').split(/\n+|(?<=[.!?])\s+/).map((s) => s.replace(/\s+/g, ' ').trim())
  return parts.filter((s) => s && !NOISE.test(s) && !/^(each|only|\/-|set is|anti-tarnish)$/i.test(s)).join(' ').replace(/\s+([.,!?])/g, '$1').trim()
}
function guessName(caption = '') {
  const first = caption.split('\n').map((s) => s.replace(EMOJI, '').replace(/#\S+/g, '').trim()).find((s) => s && !NOISE.test(s)) || 'Bhuvi Ornament'
  return first.replace(/^new!?\s+/i, '').replace(/!+\s.*$/, '').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').replace(/[!.]+$/, '').trim().slice(0, 60)
}
// The product name (first caption line) decides first; the rest of the caption only when the name says nothing.
function catFrom(t) {
  if (/jadai|billai|hair accessor/.test(t)) return 'Hair Accessories'
  if (/necklace set|choker/.test(t)) return 'Necklaces'
  if (/necklace (and|&|with)( matching)? earrings|set\b.*earrings|choker/.test(t)) return 'Necklaces' // sets live under Necklaces
  if (/kolusu|anklet|payal|kolus/.test(t)) return 'Anklets'
  if (/bugadi/.test(t)) return 'Bugadi' // its own category since Dec 2026
  if (/bracelet|bangle/.test(t)) return 'Bracelets'
  if (/earring|jhumka|ear ?cuff|bugadi|climber|\bstuds?\b|hoop|chandbali/.test(t)) return 'Earrings'
  if (/necklace|chain|pendant|haram|malai/.test(t)) return 'Necklaces'
  return null
}
function guessCat(caption = '') {
  return catFrom(guessName(caption).toLowerCase()) || catFrom(caption.replace(/#\S+/g, '').toLowerCase()) || 'Necklaces'
}
function material(caption = '') {
  const c = caption.toLowerCase(), m = []
  if (/anti[- ]?tarnish/.test(c)) m.push('Anti-tarnish finish')
  if (/oxidi[sz]ed/.test(c)) m.push('Oxidised silver-tone finish')
  if (/antique/.test(c)) m.push('Antique gold-tone finish')
  return m.join(', ') || 'Imitation jewellery'
}
// Style filters shown inside a category on the shop page. A "styles" list in instagram-products.json wins.
// Categories a piece is also listed in, by its main category (a bugadi also shows under Earrings).
const ALSO = { Bugadi: ['Earrings'] }
// …and by what the piece is: ear cuffs/climbers and anti-tarnish pieces get their own category pages too.
const ALSO_RULES = [
  ['Ear Cuffs', (p) => (p.styles || []).includes('Ear Cuffs & Climbers')],
  ['Anti-Tarnish', (p) => (p.styles || []).some((s) => s.startsWith('Anti-Tarnish')) || /anti[\s-]?tarnish/i.test(p.name)],
]
const alsoFor = (p) => [...new Set([...(ALSO[p.cat] || []), ...ALSO_RULES.filter(([, t]) => t(p)).map(([c]) => c)])].filter((c) => c !== p.cat)

const STYLE_RULES = {
  Earrings: [
    ['Jhumkas', (p) => /jhumka/.test(p.text)],
    ['Ear Cuffs & Climbers', (p) => /ear ?cuff|climber/.test(p.text)],
    ['Drops & Danglers', (p) => /drop|dangle|chandbali/.test(p.name) && !/jhumka/.test(p.name)],
    ['Studs, Hoops & Minimal', (p) => /\bstuds?\b|hoop|minimal|korean/.test(p.text) && !/jhumka|bugadi|ear ?cuff|climber/.test(p.name)],
    ['Statement', (p) => /statement/.test(p.name)],
    ['Multi-pair Packs', (p) => /\d+ pairs/.test(p.name)],
    ['Oxidised', (p) => /oxidi[sz]ed/.test(p.all)],
    ['Antique', (p) => /antique/.test(p.all)],
    ['Anti-Tarnish', (p) => /anti[- ]?tarnish/.test(p.all)],
  ],
  Necklaces: [
    ['Sets with Earrings', (p) => /\bset\b|earrings?/.test(p.name) || /(matching|and|with) earrings/.test(p.text)],
    ['Anti-Tarnish Chains', (p) => /anti[- ]?tarnish/.test(p.all)],
    ['Invisible Chains', (p) => /invisible/.test(p.text)],
    ['Layered', (p) => /double|layer/.test(p.name)],
    ['Traditional & Temple', (p) => /lakshmi|venkatachalapathy|temple|traditional/.test(p.text)],
  ],
}
export const STYLE_ORDER = Object.fromEntries(Object.entries(STYLE_RULES).map(([c, r]) => [c, r.map(([s]) => s)]))
function stylesOf(p) {
  const name = p.name.toLowerCase(), text = `${name} ${p.desc || ''}`.toLowerCase()
  const ctx = { name, text, all: `${text} ${(p.mat || '').toLowerCase()}` }
  return (STYLE_RULES[p.cat] || []).filter(([, test]) => test(ctx)).map(([s]) => s)
}
const tagsOf =(c = '') => (c.match(/#\w+/g) || []).map((t) => t.slice(1).toLowerCase()).filter((t) => !['bhuviornaments', 'coimbatore'].includes(t)).join(' ')
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// Compares the posts with the catalogue. Products already there are updated in place; new ones are returned
// in `added` without a photo, which the caller stores before calling finishCatalog.
//   replace  drop products that did not come from Instagram
//   only     Set of post ids to act on; the others are left as they are (default: all posts)
export function mergePosts(catalog, media, overrides, { replace = false, only = null } = {}) {
  const kept = catalog.products.filter((p) => p.igId || !replace)
  const byIg = new Map(kept.filter((p) => p.igId).map((p) => [p.igId, p]))
  const ids = new Set(kept.map((p) => p.id))
  const newest = Math.max(...media.map((m) => Date.parse(m.timestamp)))
  const added = [], changed = [], needsPrice = [], skipped = []
  for (const post of [...media].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))) {
    if (only && !only.has(post.id)) continue
    const o = overrides[post.id] || {}
    if (o.skip) { skipped.push(post); continue }
    if (byIg.has(post.id)) { // already on the site: only the name, category, description and price from the file are re-applied
      const p = byIg.get(post.id), changes = [], was = p.name
      const set = (field, to) => { changes.push({ field, from: p[field], to }); p[field] = to }
      if (o.name && o.name !== p.name) set('name', o.name)
      if (o.cat && o.cat !== p.cat) set('cat', o.cat)
      if (o.desc && o.desc !== p.desc) set('desc', o.desc)
      if (o.price != null && o.price !== p.price) { if (p.mrp <= p.price) p.mrp = o.price; set('price', o.price); p.mrp = Math.max(p.mrp, p.price) }
      // A caption edited to say "Sold out" marks the piece sold out on the site. (Restocking is done in admin,
      // so a caption without "sold out" never changes the stock.)
      if (isSoldOut(post.caption) && p.stock > 0) set('stock', 0)
      if (changes.length) changed.push({ igId: post.id, name: was, changes })
      continue
    }
    const price = o.price ?? parsePrice(post.caption)
    const name = o.name || guessName(post.caption)
    if (price == null) { needsPrice.push({ name, post }); continue }
    let id = slug(name) || `ig-${post.id}`
    for (let n = 2; ids.has(id); n++) id = `${slug(name)}-${n}`
    ids.add(id)
    added.push({ post, product: {
      id, name, cat: o.cat || guessCat(post.caption), price, mrp: price,
      stock: isSoldOut(post.caption) ? 0 : DEFAULT_STOCK,
      tags: tagsOf(post.caption), isNew: newest - Date.parse(post.timestamp) <= NEW_DAYS * 864e5, best: false,
      desc: o.desc || description(post.caption) || name, vars: [], mat: material(post.caption),
      sku: `BO-${post.id.slice(-6)}`, img: '', igId: post.id, ig: post.permalink, posted: post.timestamp.slice(0, 10),
    } })
  }
  return { added, kept, changed, needsPrice, skipped }
}

// Puts the new products in and brings styles, categories and offers in line with them.
export function finishCatalog(catalog, added, kept, overrides) {
  catalog.products = [...added, ...kept].sort((a, b) => (b.posted || '').localeCompare(a.posted || ''))
  for (const p of catalog.products) {
    const styles = (p.igId && overrides[p.igId]?.styles) || stylesOf(p)
    if (styles.length) p.styles = styles; else delete p.styles
    // Extra categories: from instagram-products.json ("also"), else the default below for pieces that never
    // had any set. A choice made in Admin (even "none") is kept.
    const also = p.igId && overrides[p.igId]?.also
    if (also) p.also = also
    else if (p.also === undefined && alsoFor(p).length) p.also = alsoFor(p)
  }
  catalog.settings.styles = STYLE_ORDER
  catalog.settings.ig ||= 'bhuvi.ornaments' // Instagram username, used for the "Message us on Instagram" link
  const liveIds = new Set(catalog.products.map((p) => p.id))
  const order = ['Necklaces', 'Earrings', 'Bugadi', 'Ear Cuffs', 'Bracelets', 'Bangles', 'Anklets', 'Anti-Tarnish', 'Rings', 'Hair Accessories', 'Bridal']
  const used = [...new Set(catalog.products.flatMap((p) => [p.cat, ...(p.also || [])]))]
  // Keep the categories (and order) set in Admin → Categories, even empty ones; add any new ones in use.
  const known = catalog.settings.cats || []
  const cats = [...known]
  for (const c of [...order.filter((c) => used.includes(c)), ...used.filter((c) => !order.includes(c))]) {
    if (cats.includes(c)) continue
    // Slot a new category in after the one it follows in `order` (Bugadi after Earrings), else at the end.
    const before = order.slice(0, order.indexOf(c)).reverse().find((x) => cats.includes(x))
    cats.splice(before ? cats.indexOf(before) + 1 : cats.length, 0, c)
  }
  catalog.settings.cats = cats
  for (const o of catalog.offers || []) {
    o.items = Object.fromEntries(Object.entries(o.items || {}).filter(([id]) => liveIds.has(id)))
    if (!Object.keys(o.items).length) o.active = false
  }
}

// ---- the admin button ----
const overridesFile = new URL('../../scripts/instagram-products.json', import.meta.url)
const MAX_PHOTO = 8 * 1024 * 1024

// Thrown for problems the admin should read as they are.
export class ImportError extends Error { constructor(msg, status = 502) { super(msg); this.status = status } }

async function fetchCover(post) {
  const r = await fetch(coverUrl(post), { signal: AbortSignal.timeout(15000) })
  const buf = Buffer.from(await r.arrayBuffer())
  if (!r.ok || buf[0] !== 0xff || buf[1] !== 0xd8 || buf.length > MAX_PHOTO) throw new Error(`no usable cover photo (${r.status})`)
  return buf
}

// Without `ids`: says what an import would do and saves nothing.
// With `ids` (post ids ticked in the admin): imports those posts and saves the catalogue.
export async function runImport(store, env, ids = null) {
  const token = env.IG_PAGE_TOKEN || env.IG_ACCESS_TOKEN
  const missing = [...(token ? [] : ['IG_PAGE_TOKEN']), ...(env.IG_USER_ID ? [] : ['IG_USER_ID'])]
  if (missing.length) return { configured: false, missing }

  const saved = await store.getCatalog()
  if (!saved) throw new ImportError('There is no live catalogue yet. Save any change in admin first, then import.', 409)
  const catalog = JSON.parse(saved.text)
  const overrides = JSON.parse(await readFile(overridesFile, 'utf8'))
  let media
  try { media = await listMedia(token, env.IG_USER_ID) } catch (e) { throw new ImportError(e.message.startsWith('Instagram API') ? e.message : 'Could not reach Instagram. Try again in a minute.') }

  const { added, kept, changed, needsPrice, skipped } = mergePosts(catalog, media, overrides, { only: ids && new Set(ids) })
  if (!ids) return {
    configured: true, posts: media.length, skipped: skipped.length, changed,
    added: added.map(({ product: p }) => ({ igId: p.igId, name: p.name, cat: p.cat, price: p.price, stock: p.stock, ig: p.ig })),
    needsPrice: needsPrice.map(({ name, post }) => ({ name, ig: post.permalink })),
  }

  // Store the photos a few at a time. A piece whose photo fails is left out, so the next import picks it up again.
  const ready = new Set(), failed = [], todo = [...added]
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let a; (a = todo.shift());) {
      try { a.product.img = await store.putImage(a.product.id, await fetchCover(a.post)); ready.add(a) } catch (e) { console.error(`Photo for ${a.post.id}:`, e.message); failed.push(a.product.name) }
    }
  }))
  const products = added.filter((a) => ready.has(a)).map((a) => a.product)
  if (products.length || changed.length) {
    finishCatalog(catalog, products, kept, overrides)
    await store.putCatalog(JSON.stringify(catalog, null, 2) + '\n', saved.etag) // refuses if someone saved meanwhile
  }
  return { configured: true, added: products.length, changed: changed.length, failed }
}
