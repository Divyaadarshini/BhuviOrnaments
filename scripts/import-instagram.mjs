#!/usr/bin/env node
// Imports bhuvi.ornaments Instagram reels into public/catalog.json as products.
//
//   node scripts/import-instagram.mjs                 add new posts, keep existing products as they are
//   node scripts/import-instagram.mjs --replace       also remove products that did not come from Instagram
//   node scripts/import-instagram.mjs --from <dir>    use a saved export (<dir>/media.json + <dir>/covers/<id>.jpg)
//                                                     instead of calling the Instagram API
//   node scripts/import-instagram.mjs --live <url>    update the hosted site's live catalogue (see liveApi below)
//
// Credentials come from .env (IG_ACCESS_TOKEN, IG_USER_ID, optional IG_APP_ID + IG_APP_SECRET).
// With the app ID and secret set, a short-lived token is swapped for a 60-day one, and that for a
// non-expiring Page token (IG_PAGE_TOKEN), both saved back to .env. Once IG_PAGE_TOKEN is there it is used directly.
//
// Names and categories come from scripts/instagram-products.json, keyed by Instagram post id.
// Prices live there too ("price"); a post without one falls back to the price written in its caption.
// Posts not listed there get a name and category guessed from the caption; edit the file and re-run to fix them.
// Products already in the catalogue (matched by their `igId`) only get their name, category, price and "desc"
// re-applied from that file, so stock, best-seller and other edits made in the admin screen survive a re-run.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const CATALOG = path.join(ROOT, 'public/catalog.json')
const IMG_DIR = path.join(ROOT, 'public/images/products')
const OVERRIDES = path.join(ROOT, 'scripts/instagram-products.json')
const ENV = path.join(ROOT, '.env')
const API = 'https://graph.facebook.com/v21.0'
const DEFAULT_STOCK = 10
const NEW_DAYS = 14

const args = process.argv.slice(2)
const replace = args.includes('--replace')
const from = args.includes('--from') ? path.resolve(args[args.indexOf('--from') + 1]) : null
const live = args.includes('--live') ? args[args.indexOf('--live') + 1].replace(/\/+$/, '') : null

// --live <site url>: read and save the catalogue on the hosted site (the one the admin screen edits)
// instead of only public/catalog.json, and upload new cover photos there. Uses ADMIN_PASSWORD from .env.
// public/catalog.json is still written as a local copy.
async function liveApi(given) {
  const env = readEnv()
  if (!env.ADMIN_PASSWORD) throw new Error('Set ADMIN_PASSWORD in .env (the same passcode as on the site) to use --live')
  // Find the site's final address first (e.g. bhuviornaments.in → www.bhuviornaments.in). Photo uploads and the
  // catalogue save are too large to survive a redirect, so every request goes straight to the final address.
  let site = given
  try { site = new URL((await fetch(`${given}/api/catalog`, { method: 'HEAD' })).url).origin } catch {}
  if (site !== given) console.log(`(${given} redirects to ${site}; using that.)`)
  const call = async (url, opts = {}) => {
    let r
    try { r = await fetch(site + url, opts) } catch (e) { throw new Error(`could not reach ${site}${url.split('?')[0]} (${e.cause?.code || e.cause?.message || e.message})`) }
    const body = r.headers.get('content-type')?.includes('json') ? await r.json() : null
    return { r, body }
  }
  const { r, body } = await call('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: env.ADMIN_PASSWORD }) })
  if (!r.ok) throw new Error(`Login to ${site} failed: ${body?.error || r.status}`)
  const auth = { Authorization: `Bearer ${body.token}` }
  return {
    async load() {
      const { r, body } = await call('/api/catalog?fresh=1', { cache: 'no-store' })
      if (r.ok) return { catalog: body, version: r.headers.get('x-catalog-version') }
      if (r.status === 404) return null // nothing saved on the site yet: start from the local file
      throw new Error(`Could not read the live catalogue (${r.status})`)
    },
    async upload(file, name) {
      const { r, body } = await call(`/api/upload?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', ...auth }, body: fs.readFileSync(file) })
      if (!r.ok) throw new Error(`Photo upload failed: ${body?.error || r.status}`)
      return body.src
    },
    async save(catalog, version) {
      const { r, body } = await call('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth, ...(version ? { 'X-Catalog-Version': version } : {}) }, body: JSON.stringify(catalog) })
      if (!r.ok) throw new Error(`Saving to ${site} failed: ${body?.error || r.status}`)
    },
  }
}

function readEnv() {
  if (!fs.existsSync(ENV)) return {}
  return Object.fromEntries(fs.readFileSync(ENV, 'utf8').split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
}
function writeEnvValue(key, value) {
  const txt = fs.readFileSync(ENV, 'utf8')
  const re = new RegExp(`^${key}=.*$`, 'm')
  fs.writeFileSync(ENV, re.test(txt) ? txt.replace(re, `${key}=${value}`) : `${txt.trimEnd()}\n${key}=${value}\n`, { mode: 0o600 })
}

async function graph(url, token) {
  const r = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  const j = await r.json()
  if (j.error) throw new Error(`Instagram API: ${j.error.message}`)
  return j
}

async function longLivedToken(env) {
  if (!env.IG_APP_ID || !env.IG_APP_SECRET) return env.IG_ACCESS_TOKEN
  // Meta's token exchange only accepts these as query parameters, sent straight to Meta over HTTPS.
  const q = new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: env.IG_APP_ID, client_secret: env.IG_APP_SECRET, fb_exchange_token: env.IG_ACCESS_TOKEN })
  try {
    const j = await graph(`${API}/oauth/access_token?${q}`)
    if (j.access_token && j.access_token !== env.IG_ACCESS_TOKEN) {
      writeEnvValue('IG_ACCESS_TOKEN', j.access_token)
      console.log(`Saved a long-lived token to .env${j.expires_in ? ` (valid ~${Math.round(j.expires_in / 86400)} days)` : ''}.`)
    }
    return j.access_token || env.IG_ACCESS_TOKEN
  } catch (e) {
    console.warn(`Could not extend the token (${e.message}); using it as is.`)
    return env.IG_ACCESS_TOKEN
  }
}

// A Page token made from a long-lived user token does not expire, so scheduled imports keep working.
// It is saved to .env as IG_PAGE_TOKEN and used from then on. It stops working only if the Facebook
// password changes, the app loses its permissions or the Page is removed — then delete the
// IG_PAGE_TOKEN line, put a fresh Graph API Explorer token in IG_ACCESS_TOKEN and run the import again.
async function pageToken(env, userToken) {
  if (!env.IG_APP_ID || !env.IG_APP_SECRET) return null
  try {
    const { data } = await graph(`${API}/me/accounts?fields=access_token,instagram_business_account`, userToken)
    const page = data.find((p) => p.instagram_business_account?.id === env.IG_USER_ID)
    if (!page?.access_token) return null
    // Meta's debug endpoint only takes the app token as a query parameter, sent straight to Meta over HTTPS.
    const q = new URLSearchParams({ input_token: page.access_token, access_token: `${env.IG_APP_ID}|${env.IG_APP_SECRET}` })
    const d = (await graph(`${API}/debug_token?${q}`)).data
    if (!d?.is_valid || d.expires_at !== 0) return null // only keep it if Meta says it never expires
    writeEnvValue('IG_PAGE_TOKEN', page.access_token)
    console.log('Saved a non-expiring Page token to .env (IG_PAGE_TOKEN).')
    return page.access_token
  } catch (e) {
    console.warn(`Could not make a Page token (${e.message}); using the user token.`)
    return null
  }
}

async function fetchMedia() {
  if (from) return JSON.parse(fs.readFileSync(path.join(from, 'media.json'), 'utf8'))
  const env = readEnv()
  if (!(env.IG_PAGE_TOKEN || env.IG_ACCESS_TOKEN) || !env.IG_USER_ID) throw new Error('Set IG_ACCESS_TOKEN and IG_USER_ID in .env')
  let token = env.IG_PAGE_TOKEN
  if (!token) { const user = await longLivedToken(env); token = (await pageToken(env, user)) || user }
  const fields = 'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}'
  let url = `${API}/${env.IG_USER_ID}/media?limit=50&fields=${fields}`
  const all = []
  while (url) {
    const j = await graph(url, token)
    all.push(...j.data)
    url = j.paging?.next ? j.paging.next.replace(/access_token=[^&]+&?/, '') : null
  }
  return all
}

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

function saveImage(post, dest) {
  const tmp = `${dest}.download`
  const local = from && path.join(from, 'covers', `${post.id}.jpg`)
  return (async () => {
    if (local && fs.existsSync(local)) fs.copyFileSync(local, tmp)
    else {
      const url = post.thumbnail_url || post.media_url || post.children?.data?.[0]?.media_url
      const r = await fetch(url)
      if (!r.ok) throw new Error(`cover download failed (${r.status})`)
      fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()))
    }
    try { // macOS: shrink to 900px tall and recompress; elsewhere keep the original
      execFileSync('sips', ['-Z', '900', '-s', 'format', 'jpeg', '-s', 'formatOptions', '72', tmp, '--out', dest], { stdio: 'ignore' })
      fs.unlinkSync(tmp)
    } catch { fs.renameSync(tmp, dest) }
  })()
}

async function main() {
  const media = await fetchMedia()
  const overrides = fs.existsSync(OVERRIDES) ? JSON.parse(fs.readFileSync(OVERRIDES, 'utf8')) : {}
  const site = live && await liveApi(live)
  const remote = site && await site.load()
  const catalog = remote?.catalog || JSON.parse(fs.readFileSync(CATALOG, 'utf8'))
  if (site) console.log(remote ? `Using the live catalogue from ${live}.` : `${live} has no saved catalogue yet; starting from public/catalog.json.`)
  const kept = catalog.products.filter((p) => p.igId || !replace)
  const byIg = new Map(kept.filter((p) => p.igId).map((p) => [p.igId, p]))
  const ids = new Set(kept.map((p) => p.id))
  const newest = Math.max(...media.map((m) => Date.parse(m.timestamp)))
  fs.mkdirSync(IMG_DIR, { recursive: true })

  const added = [], needsPrice = [], skipped = [], updated = new Set(), soldOut = []
  for (const post of [...media].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))) {
    const o = overrides[post.id] || {}
    if (o.skip) { skipped.push(post); continue }
    if (byIg.has(post.id)) { // already on the site: only the name, category and price from the file are re-applied
      const p = byIg.get(post.id)
      if (o.name && o.name !== p.name) { p.name = o.name; updated.add(p.id) }
      if (o.cat && o.cat !== p.cat) { p.cat = o.cat; updated.add(p.id) }
      if (o.desc && o.desc !== p.desc) { p.desc = o.desc; updated.add(p.id) }
      if (o.price != null && o.price !== p.price) { if (p.mrp <= p.price) p.mrp = o.price; p.price = o.price; p.mrp = Math.max(p.mrp, p.price); updated.add(p.id) }
      // A caption edited to say "Sold out" marks the piece sold out on the site. (Restocking is done in admin,
      // so a caption without "sold out" never changes the stock.)
      if (isSoldOut(post.caption) && p.stock > 0) { p.stock = 0; soldOut.push(p.name) }
      continue
    }
    const price = o.price ?? parsePrice(post.caption)
    const name = o.name || guessName(post.caption)
    if (price == null) { needsPrice.push({ name, post }); continue }
    let id = slug(name) || `ig-${post.id}`
    for (let n = 2; ids.has(id); n++) id = `${slug(name)}-${n}`
    ids.add(id)
    let img = `/images/products/${id}.jpg`
    await saveImage(post, path.join(ROOT, 'public', img))
    if (site) img = await site.upload(path.join(ROOT, 'public', img), id)
    added.push({
      id, name, cat: o.cat || guessCat(post.caption), price, mrp: price,
      stock: isSoldOut(post.caption) ? 0 : DEFAULT_STOCK,
      tags: tagsOf(post.caption), isNew: newest - Date.parse(post.timestamp) <= NEW_DAYS * 864e5, best: false,
      desc: o.desc || description(post.caption) || name, vars: [], mat: material(post.caption),
      sku: `BO-${post.id.slice(-6)}`, img, igId: post.id, ig: post.permalink, posted: post.timestamp.slice(0, 10),
    })
  }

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
  if (site) { await site.save(catalog, remote?.version); console.log(`Saved to ${live}.`) } // site first; stop here if it refused
  fs.writeFileSync(CATALOG, JSON.stringify(catalog, null, 2) + '\n') // local copy

  console.log(`Added ${added.length} products, updated ${updated.size} (${catalog.products.length} in the catalogue).`)
  if (soldOut.length) console.log(`Marked sold out (caption says so): ${soldOut.join(', ')}`)
  if (skipped.length) console.log(`Skipped ${skipped.length} posts marked "skip" in instagram-products.json.`)
  if (needsPrice.length) {
    console.log(`\nNo price found for ${needsPrice.length} posts. Add "price" for them in scripts/instagram-products.json and re-run:`)
    for (const { name, post } of needsPrice) console.log(`  ${post.id}  ${name}  ${post.permalink}`)
  }
}

main().catch((e) => { console.error(`Import stopped: ${e.message}${e.cause ? ` (${e.cause.code || e.cause.message})` : ''}`); process.exit(1) })
