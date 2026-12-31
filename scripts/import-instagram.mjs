#!/usr/bin/env node
// Imports bhuvi.ornaments Instagram reels into public/catalog.json as products.
//
//   node scripts/import-instagram.mjs                 add new posts, keep existing products as they are
//   node scripts/import-instagram.mjs --replace       also remove products that did not come from Instagram
//   node scripts/import-instagram.mjs --from <dir>    use a saved export (<dir>/media.json + <dir>/covers/<id>.jpg)
//                                                     instead of calling the Instagram API
//   node scripts/import-instagram.mjs --live <url>    update the hosted site's live catalogue (see liveApi below)
//
// The rules for reading captions and updating the catalogue live in api/_lib/instagram.js, shared with the
// "Import from Instagram" button in the admin.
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
import { API, coverUrl, finishCatalog, graph, listMedia, mergePosts } from '../api/_lib/instagram.js'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const CATALOG = path.join(ROOT, 'public/catalog.json')
const IMG_DIR = path.join(ROOT, 'public/images/products')
const OVERRIDES = path.join(ROOT, 'scripts/instagram-products.json')
const ENV = path.join(ROOT, '.env')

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
  return listMedia(token, env.IG_USER_ID)
}

function saveImage(post, dest) {
  const tmp = `${dest}.download`
  const local = from && path.join(from, 'covers', `${post.id}.jpg`)
  return (async () => {
    if (local && fs.existsSync(local)) fs.copyFileSync(local, tmp)
    else {
      const url = coverUrl(post)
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
  const { added, kept, changed, skipped, needsPrice } = mergePosts(catalog, media, overrides, { replace })
  fs.mkdirSync(IMG_DIR, { recursive: true })
  for (const { product, post } of added) {
    const img = `/images/products/${product.id}.jpg`
    await saveImage(post, path.join(ROOT, 'public', img))
    product.img = site ? await site.upload(path.join(ROOT, 'public', img), product.id) : img
  }
  finishCatalog(catalog, added.map((a) => a.product), kept, overrides)
  if (site) { await site.save(catalog, remote?.version); console.log(`Saved to ${live}.`) } // site first; stop here if it refused
  fs.writeFileSync(CATALOG, JSON.stringify(catalog, null, 2) + '\n') // local copy

  const updated = changed.filter((c) => c.changes.some((x) => x.field !== 'stock')), soldOut = changed.filter((c) => c.changes.some((x) => x.field === 'stock')).map((c) => c.name)
  console.log(`Added ${added.length} products, updated ${updated.length} (${catalog.products.length} in the catalogue).`)
  if (soldOut.length) console.log(`Marked sold out (caption says so): ${soldOut.join(', ')}`)
  if (skipped.length) console.log(`Skipped ${skipped.length} posts marked "skip" in instagram-products.json.`)
  if (needsPrice.length) {
    console.log(`\nNo price found for ${needsPrice.length} posts. Add "price" for them in scripts/instagram-products.json and re-run:`)
    for (const { name, post } of needsPrice) console.log(`  ${post.id}  ${name}  ${post.permalink}`)
  }
}

main().catch((e) => { console.error(`Import stopped: ${e.message}${e.cause ? ` (${e.cause.code || e.cause.message})` : ''}`); process.exit(1) })
