import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useCatalog } from '../context/CatalogContext'
import { useCart } from '../context/CartContext'
import ProductArt from '../components/ProductArt'
import ProductCard from '../components/ProductCard'
import BackButton from '../components/BackButton'
import PriceTag from '../components/PriceTag'
import { fmt } from '../services/catalog'
import { waLink } from '../services/whatsapp'
import { WaIcon, IgIcon } from '../components/SocialIcons'
import { heartRain } from '../services/hearts'
import { track, trackOnce } from '../services/track'
import CartButton from '../components/CartButton'
import { catsOf, inCat } from '../services/categories'
export default function Product() {
  const { id } = useParams(), { products, settings } = useCatalog(), { add, wish, toggleWish } = useCart()
  const move = useSearchParams()[0].get('move') && wish.includes(id) // came from the wishlist's "Move to cart" to pick an option
  const p = products.find((x) => x.id === id), [v, setV] = useState(''), [q, setQ] = useState(1), [pic, setPic] = useState(0), [hold, setHold] = useState(false), [tick, setTick] = useState(0), strip = useRef(), rail = useRef()
  useEffect(() => { if (p) trackOnce('view', p.id) }, [p?.id])
  useEffect(() => { setV(p?.vars[0] || ''); setQ(1); setPic(0); if (p) document.title = `${p.name} — Bhuvi Ornaments` }, [id, p?.name])
  const pics0 = p?.img ? 1 + (p.imgs?.length || 0) : 0
  // Slideshow: move to the next photo every 2 seconds. Pauses while the pointer is over the photo,
  // restarts the 2 seconds after a thumbnail is tapped, and stays still for reduced-motion users.
  useEffect(() => {
    if (pics0 < 2 || hold || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setTimeout(() => setPic((i) => (i + 1) % pics0), 2000)
    return () => clearTimeout(t)
  }, [pic, pics0, hold, id, tick])
  useEffect(() => { // keep the active thumbnail visible in the strip without scrolling the page
    const el = strip.current?.children[pic]
    if (el) strip.current.scrollTo({ left: el.offsetLeft - strip.current.offsetLeft - 8, behavior: 'smooth' })
  }, [pic])
  if (!p) return <div className="wrap empty"><h2>We couldn’t find that piece</h2><Link className="btn" to="/shop">Back to shop</Link></div>
  const msg = `Hi, I would like to order:\n${p.name}${v ? ` (${v})` : ''}\nQty: ${q}\nPrice: ${fmt(p.price)}\n\nPlease share the next steps.`
  const out = p.stock <= 0
  // Similar pieces: same category first, then shared styles (Jhumkas, Temple…) and a close price; in-stock first.
  const shares = (x) => catsOf(x).some((c) => inCat(p, c)) // shares any category with this piece
  const similar = products.filter((x) => x.id !== p.id).map((x) => ({ x, s: (shares(x) ? 10 : 0) + (x.styles || []).filter((st) => p.styles?.includes(st)).length * 4 - Math.min(4, Math.abs(x.price - p.price) / 150) - (x.stock <= 0 ? 6 : 0) }))
    .filter(({ x, s }) => shares(x) || s > 0).sort((a, b) => b.s - a.s).slice(0, 12).map(({ x }) => x)
  // Photos: `img` is the cover, extra photos live in `imgs` as [src, label] pairs (managed in the admin screen).
  const pics = p?.img ? [[p.img, p.imgLabel || ''], ...(p.imgs || [])] : []
  const showLabels = pics.some(([, l]) => l)
  return (<>
    <BackButton bar fallback={`/shop/${p.cat.toLowerCase()}`} />
    <div className="wrap pd">
      <div>
        <div className={`art pd-art ${pics.length ? 'slides' : ''}`} onPointerEnter={(e) => e.pointerType === 'mouse' && setHold(true)} onPointerLeave={() => setHold(false)}>
          {out && <span className="tag out pd-out">Sold out</span>}
          {/* The whole photo is shown, never cropped. */}
          {pics.length ? pics.map(([src, label], i) => (
            <div key={src + i} className={`ph ${i === pic ? 'on' : ''}`} aria-hidden={i !== pic}>
              <img src={src} alt={label ? `${p.name} – ${label.replace(/^.*?–\s*/, '')}` : p.name} />
            </div>)) : <ProductArt p={p} />}
        </div>
        {pics.length > 1 && <div className="thumbs" ref={strip}>{pics.map(([src, label], i) => <button key={src + i} className={i === pic ? 'on' : ''} onClick={() => { setPic(i); setTick((n) => n + 1) }} aria-label={`Show photo ${i + 1} of ${pics.length}`} aria-pressed={i === pic}><img src={src} alt="" loading="lazy" />{showLabels && <span>{label.replace(/^.*?–\s*/, '') || '\u00a0'}</span>}</button>)}</div>}
      </div>
      <div>
        <div className="cc"><Link to={`/shop/${p.cat.toLowerCase()}`} className="lk">{p.cat}</Link> · SKU {p.sku}</div>
        <h1 className="pd-h">{p.name}</h1><PriceTag p={p} big />
        <p>{p.desc}</p>
        <div className="ig-links">
          {p.ig && <a href={p.ig} target="_blank" rel="noopener noreferrer" data-track="off" onClick={() => track('reel', p.id)}><IgIcon />Watch the reel on Instagram</a>}
          {settings.ig && <a href={`https://ig.me/m/${settings.ig}`} target="_blank" rel="noopener noreferrer"><IgIcon />Message us on Instagram</a>}
        </div>
        <div className="cc" style={{ color: out ? 'var(--err)' : p.stock > 3 ? 'var(--ok)' : 'var(--warn)' }}>{out ? 'Sold out' : p.stock > 3 ? 'In stock' : `Only ${p.stock} left`}</div>
        {p.vars.length > 0 && <div className="opts">{p.vars.map((x) => <button key={x} className={`chip ${v === x ? 'on' : ''}`} onClick={() => setV(x)}>{x}</button>)}</div>}
        <div className="q" style={{ margin: '12px 0 14px' }}><button onClick={() => setQ(Math.max(1, q - 1))}>−</button><span>{q}</span><button onClick={() => setQ(Math.min(p.stock || 1, q + 1))}>+</button></div>
        <div className="pd-acts">
          {out ? <button className="btn" disabled>Sold out</button> : <CartButton label={move ? 'Move to cart' : 'Add to cart'} onAdd={() => { add(p, v, q); if (move) toggleWish(p.id) }} />}
          {/* A sold-out piece can't be ordered; the WhatsApp button asks about a restock instead. */}
          <a className="btn wa" target="_blank" rel="noopener noreferrer" data-track={out ? undefined : 'off'} onClick={() => { if (!out) { track('orders'); track('order', p.id) } }} href={waLink(settings.wa, out ? `Hi, is ${p.name} coming back in stock? Please let me know when it's available.` : msg)}><WaIcon size={20} mono />{out ? 'Ask about restock' : 'Order on WhatsApp'}</a>
          <button className={`btn wish ${wish.includes(p.id) ? 'on' : ''}`} aria-pressed={wish.includes(p.id)} onClick={() => { if (!wish.includes(p.id)) heartRain(); toggleWish(p.id) }}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
            {wish.includes(p.id) ? 'In wishlist' : 'Wishlist'}
          </button>
        </div>
        <div style={{ marginTop: 22 }}>
          <details open><summary>Product details</summary><p>SKU {p.sku}. Hand-checked before dispatch.</p></details>
          <details><summary>Care instructions</summary><p>Keep your jewellery away from water and perfume. Store it in the pouch.</p></details>
          <details><summary>Shipping information</summary><p>Ships within 2 business days. {settings.free > 0 && `Free shipping on orders above ${fmt(settings.free)}. `}{settings.free > 0 ? 'Below that, shipping' : 'Shipping'} depends on your location; we confirm it on WhatsApp when you place your order.</p></details>
          <details><summary>Return / exchange</summary>
            <p>Every piece is quality-checked and packed with care before it ships.</p>
            <p>As a small business, we don’t accept returns or exchanges unless your order arrives damaged.</p>
            <p>Please record an unboxing video from the moment you open the package. If anything arrives damaged, <a className="lk" href={waLink(settings.wa, `Hi, my order arrived damaged (${p.name}). I'm sharing my unboxing video.`)} target="_blank" rel="noopener noreferrer"><WaIcon size={15} />send us the video on WhatsApp</a> and we’ll be happy to help.</p>
          </details>
        </div>
      </div>
    </div>
    {similar.length > 0 && <section className="similar"><div className="wrap">
      <div className="head"><div className="sim-h"><span className="sim-eyebrow">✦ Handpicked for you</span><h2>You may also like</h2></div>
        <div className="hs-arrows"><button type="button" aria-label="Scroll left" onClick={() => rail.current?.scrollBy({ left: -rail.current.clientWidth * 0.8, behavior: 'smooth' })}>‹</button><button type="button" aria-label="Scroll right" onClick={() => rail.current?.scrollBy({ left: rail.current.clientWidth * 0.8, behavior: 'smooth' })}>›</button></div>
      </div>
      <div className="hscroll" ref={rail}>{similar.map((x) => <ProductCard key={x.id} p={x} />)}</div>
    </div></section>}
  </>)
}
