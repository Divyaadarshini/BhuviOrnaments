import { catsOf, inCat } from './categories'
// Search suggestions built from the products on the site: categories, style filters (Jhumkas,
// Bugadi…), words that appear in product names (Lakshmi, Peacock, Pearl…), and matching products.
const STOP = new Set(['with', 'and', 'the', 'for', 'set', 'sets', 'pair', 'pairs', 'designs', 'design', 'collection', 'touch', 'every', 'simple', 'pretty', 'elegant', 'elegance', 'beautiful', 'beauty', 'charm', 'detail', 'little', 'traditional', 'available', 'new'])
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1)
export const textOf = (p) => [p.name, catsOf(p).join(' '), p.desc, p.tags, p.sku].join(' ').toLowerCase()

export function buildIndex(products, settings) {
  const texts = products.map(textOf)
  const count = (term) => texts.filter((t) => t.includes(term.toLowerCase())).length
  const out = []
  for (const c of settings.cats || []) out.push({ kind: 'cat', label: c, to: `/shop/${c.toLowerCase()}`, n: products.filter((p) => inCat(p, c)).length })
  for (const [c, list] of Object.entries(settings.styles || {}))
    for (const s of list) {
      const n = products.filter((p) => inCat(p, c) && p.styles?.includes(s)).length
      if (n) out.push({ kind: 'style', label: s, sub: c, to: `/shop/${c.toLowerCase()}?style=${encodeURIComponent(s)}`, n })
    }
  const seen = new Set(out.map((o) => o.label.toLowerCase()))
  const words = new Map()
  for (const p of products)
    for (const w of p.name.toLowerCase().replace(/\(.*?\)/g, ' ').split(/[^a-z]+/))
      if (w.length >= 4 && !STOP.has(w)) words.set(w, (words.get(w) || 0) + 1)
  for (const [w] of words) {
    const label = cap(w)
    if (seen.has(w) || seen.has(w + 's') || seen.has(w.replace(/s$/, ''))) continue
    const n = count(w)
    if (n) out.push({ kind: 'word', label, to: `/shop?q=${encodeURIComponent(w)}`, n })
  }
  return out
}

// Always listed first under "Popular searches" (by label), then the biggest categories and styles.
export const PINNED = ['Ear Cuffs', 'Bugadi', 'Anti-Tarnish']

// Best matches for what has been typed: keywords whose words start with it, then products.
// With nothing typed: the popular searches.
export function suggest(index, products, query, max = { terms: 6, items: 4 }) {
  const q = query.trim().toLowerCase()
  if (!q) {
    const pinned = PINNED.map((l) => index.find((t) => t.label === l)).filter(Boolean)
    const rest = index.filter((t) => t.kind !== 'word' && !pinned.includes(t)).sort((a, b) => b.n - a.n)
    return { terms: [...pinned, ...rest].slice(0, 8), items: [] }
  }
  const starts = (s) => s.toLowerCase().split(/[^a-z0-9]+/).some((w) => w.startsWith(q)) || s.toLowerCase().startsWith(q)
  const rank = { cat: 0, style: 1, word: 2 }
  const terms = index.filter((t) => starts(t.label)).sort((a, b) => rank[a.kind] - rank[b.kind] || b.n - a.n).slice(0, max.terms)
  const items = products.filter((p) => p.name.toLowerCase().includes(q) || p.sku?.toLowerCase() === q).slice(0, max.items)
  return { terms, items }
}
