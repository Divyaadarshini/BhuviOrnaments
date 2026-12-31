import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useCatalog } from '../context/CatalogContext'
import { useCart } from '../context/CartContext'
import Section from '../components/Section'
import ProductGrid from '../components/ProductGrid'
import BackButton from '../components/BackButton'
import { trackOnce } from '../services/track'
import { fmtDay } from '../services/catalog'
import { catsOf, inCat } from '../services/categories'
const Heart = ({ filled }) => <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" className="wl-heart"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" /></svg>
const SORTS = [['new', 'Newest'], ['lo', 'Price: low to high'], ['hi', 'Price: high to low'], ['pop', 'Popularity']]
const sortBy = (sort) => (a, b) => sort === 'lo' ? a.price - b.price : sort === 'hi' ? b.price - a.price : sort === 'pop' ? b.best - a.best : b.isNew - a.isNew

// /shop?wish=1 — saved pieces, filtered only by the categories that are actually in the wishlist.
function Wishlist() {
  const [sp, setSp] = useSearchParams(), { products } = useCatalog(), { wish } = useCart(), [sort, setSort] = useState('new')
  useEffect(() => { document.title = 'Wishlist — Bhuvi Ornaments' }, [])
  const saved = products.filter((p) => wish.includes(p.id))
  const cats = [...new Set(saved.flatMap(catsOf))]
  const wcat = cats.includes(sp.get('cat')) ? sp.get('cat') : '' // back to "All" if that category's pieces were all removed
  const list = saved.filter((p) => !wcat || inCat(p, wcat)).sort(sortBy(sort))
  const pick = (c) => setSp(c ? { wish: '1', cat: c } : { wish: '1' }, { replace: true })
  const ideas = products.filter((p) => p.stock > 0 && p.img).slice(0, 6)
  return (
    <Section lead={<BackButton fallback="/" />} title={<span className="wl-title"><Heart filled />Wishlist</span>} aside={saved.length ? `${saved.length} saved` : ''}>
      {saved.length > 0 ? <>
        {cats.length > 1 && <div className="tools">
          <button type="button" className={`chip ${!wcat ? 'on' : ''}`} onClick={() => pick('')}>All ({saved.length})</button>
          {cats.map((c) => <button type="button" key={c} className={`chip ${wcat === c ? 'on' : ''}`} onClick={() => pick(c)}>{c} ({saved.filter((p) => inCat(p, c)).length})</button>)}
        </div>}
        {saved.length > 1 && <div className="tools"><select value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>}
        <ProductGrid products={list} move />
      </> : <>
        <div className="wl-empty">
          <div className="wl-empty-ic"><Heart /></div>
          <h3>Your wishlist is empty</h3>
          <p>Tap the ♡ on any piece you love and it will wait for you here.</p>
          <Link className="btn wl-go" to="/shop">Find your sparkle ✨</Link>
        </div>
        {ideas.length > 0 && <><h3 className="wl-ideas">Pieces you might love</h3><div className="home-grid"><ProductGrid products={ideas} /></div></>}
      </>}
    </Section>)
}

export default function Shop() {
  const [sp0] = useSearchParams()
  return sp0.get('wish') ? <Wishlist /> : <Collection />
}

function Collection() {
  const { cat } = useParams(), [sp] = useSearchParams(), { products, settings, offers, sale: onSale } = useCatalog()
  const q = (sp.get('q') || '').toLowerCase().trim(), [sort, setSort] = useState('new'), [max, setMax] = useState(1e9), [n, setN] = useState(12)
  const sale = cat === 'offers', style = sp.get('style') || '', catName = settings.cats.find((c) => c.toLowerCase() === cat)
  // phones show categories and styles as single swipeable rows; keep the chosen chip in view without moving the page
  const catRow = useRef(), styleRow = useRef()
  useEffect(() => { for (const row of [catRow.current, styleRow.current]) { const on = row?.querySelector('.on'); if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2 } }, [cat, style])
  // Style filters (e.g. Jhumkas, Bugadi) for this category, only those that have at least one piece.
  const styles = (settings.styles?.[catName] || []).filter((s) => products.some((p) => inCat(p, catName) && p.styles?.includes(s)))
  useEffect(() => { if (catName) trackOnce('cat', catName) }, [catName])
  useEffect(() => { setN(12); document.title = `${sale ? 'Offers' : style || (cat ? catName || cat[0].toUpperCase() + cat.slice(1) : 'Shop')} — Bhuvi Ornaments` }, [cat, q, style])
  const list = products.filter((p) => (sale ? p.offer : !cat || inCat(p, cat)) && (!style || p.styles?.includes(style)) && p.price <= max && (!q || [p.name, catsOf(p).join(" "), p.desc, p.tags, p.sku].join(' ').toLowerCase().includes(q)))
    .sort(sortBy(sort))
  return (<>
    <Section lead={<BackButton fallback={style ? `/shop/${cat}` : cat ? '/shop' : '/'} />} title={sale ? 'Offers' : style || (cat ? catName || cat[0].toUpperCase() + cat.slice(1) : 'The collection')} aside={`${sale && offers.length === 1 ? `${offers[0].name}${offers[0].end ? `, until ${fmtDay(offers[0].end)}` : ''} · ` : ''}${list.length} piece${list.length === 1 ? '' : 's'}`}>
      <div className="tools cat-row" ref={catRow}><Link to="/shop" className={`chip lk ${!cat ? 'on' : ''}`}>All</Link>{(sale || onSale.cat) && <Link to="/shop/offers" className={`chip lk ${sale ? 'on' : ''}`}>Offers</Link>}{settings.cats.map((c) => <Link key={c} to={`/shop/${c.toLowerCase()}`} className={`chip lk ${cat === c.toLowerCase() ? 'on' : ''}`}>{c}</Link>)}</div>
      {styles.length > 0 && <div className="tools styles" ref={styleRow} aria-label={`${catName} styles`}>
        <Link to={`/shop/${cat}`} className={`chip sm lk ${!style ? 'on' : ''}`}>All {catName.toLowerCase()}</Link>
        {styles.map((s) => <Link key={s} to={`/shop/${cat}?style=${encodeURIComponent(s)}`} className={`chip sm lk ${style === s ? 'on' : ''}`}>{s}</Link>)}
      </div>}
      <div className="tools sort-row">
        <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Newest</option><option value="lo">Price: low to high</option><option value="hi">Price: high to low</option><option value="pop">Popularity</option></select>
        <select value={max} onChange={(e) => setMax(+e.target.value)}><option value={1e9}>Any price</option><option value={1000}>Under ₹1,000</option><option value={2000}>Under ₹2,000</option><option value={5000}>Under ₹5,000</option></select>
      </div>
      <ProductGrid products={list.slice(0, n)} empty={<div className="empty"><h3>{q ? `Nothing matched “${q}”` : sale ? 'No offers are running right now' : 'Nothing here yet'}</h3><p>{sale ? 'Browse all our pieces in the meantime.' : 'Try a shorter word, or browse all pieces.'}</p><Link className="btn ghost" to="/shop">{sale ? 'Shop all' : 'Clear filters'}</Link></div>} />
      {list.length > n && <div style={{ textAlign: 'center', marginTop: 30 }}><button className="btn ghost" onClick={() => setN(n + 12)}>Load more</button></div>}
    </Section>
  </>)
}
