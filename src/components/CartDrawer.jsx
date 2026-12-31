import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { useCatalog } from '../context/CatalogContext'
import ProductArt from './ProductArt'
import { fmt } from '../services/catalog'
import { calcTotals } from '../services/pricing'
import { STATES } from '../services/states'
import { buildOrder, waLink } from '../services/whatsapp'
import useStored from '../hooks/useStored'
import { WaIcon } from './SocialIcons'
import { celebrate } from '../services/hearts'
import { track } from '../services/track'
import { inCat } from '../services/categories'
// Cart layout: products → delivery details → totals → order button.
export default function CartDrawer() {
  const { lines, code, setQty, clear, open, setOpen, wish } = useCart(), { coupons, settings, products, sale } = useCatalog(), offerPic = sale.items.find((p) => p.stock > 0 && p.img)?.img
  const [c, setC] = useStored('bo_cust', {}), [err, setErr] = useState(''), close = () => setOpen(false)
  // Coupons are switched off for now (see the commented section below); restore these two lines with it.
  // const { setCode } = useCart(), [cp, setCp] = useState(code)
  // const apply = () => { const k = cp.trim().toUpperCase(); if (coupons[k]) { setCode(k); setErr('') } else { setCode(''); setErr('Coupon not valid') } }
  const [errs, setErrs] = useState({})
  // each field clears its own error as soon as it is edited
  const f = (k) => ({ value: c[k] || '', onChange: (e) => { setC({ ...c, [k]: e.target.value }); if (errs[k]) setErrs({ ...errs, [k]: '' }) }, 'aria-invalid': !!errs[k] || undefined, 'aria-describedby': errs[k] ? `err-${k}` : undefined, id: `f-${k}` })
  const Err = ({ k }) => errs[k] ? <small className="f-err" id={`err-${k}`}>{errs[k]}</small> : null
  const state = STATES.find((s) => s.toLowerCase() === (c.st || '').trim().toLowerCase()) || '' // older saved details were typed by hand
  const t = useMemo(() => calcTotals(lines, code, coupons, settings), [lines, code, coupons, settings])
  // Celebrate free shipping once: when the cart is open and the order reaches the free-shipping amount.
  // It can happen again only after the order drops below the amount.
  const [cheer, setCheer] = useState(false), cheered = useRef(false)
  useEffect(() => {
    if (!t.freeShip) { cheered.current = false; return }
    if (!open || cheered.current) return
    cheered.current = true
    const id = setTimeout(() => { // wait for the drawer to slide in
      // confetti over the whole cart, using where the drawer ends up (it may still be sliding in)
      const d = document.querySelector('.drawer')
      if (d) celebrate({ left: innerWidth - d.offsetWidth, top: 0, width: d.offsetWidth, height: innerHeight })
      setCheer(true); setTimeout(() => setCheer(false), 700)
    }, 380)
    return () => clearTimeout(id)
  }, [open, t.freeShip])
  const checkout = () => {
    const e = {}
    if (!(c.n || '').trim()) e.n = 'Please enter your name.'
    if (!/^[6-9]\d{9}$/.test((c.ph || '').replace(/\D/g, '').slice(-10))) e.ph = 'Enter a valid 10-digit mobile number.'
    if ((c.a || '').trim().length < 8) e.a = 'Please enter your full delivery address.'
    if ((c.ci || '').trim().length < 2) e.ci = 'Please enter your city.'
    if (!/^[1-9]\d{5}$/.test((c.pin || '').replace(/\s/g, ''))) e.pin = 'Enter a valid 6-digit pincode.'
    if (!state) e.st = 'Please choose your state.'
    setErrs(e)
    const first = ['n', 'ph', 'a', 'ci', 'pin', 'st'].find((k) => e[k])
    if (first) { const el = document.getElementById(`f-${first}`); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.focus({ preventScroll: true }); return }
    track('orders'); lines.forEach((l) => track('order', l.product.id)) // anonymous counts only
    setErr(''); window.open(waLink(settings.wa, buildOrder(lines, t, code, { ...c, st: state })), '_blank')
  }
  return (<>
    <div className={`ov ${open ? 'open' : ''}`} onClick={close} />
    <aside className={`drawer ${open ? 'open' : ''}`} aria-label="Cart">
      <header><h2 style={{ fontSize: 26 }}>Your cart</h2><button className="ic" onClick={close}>Close</button></header>
      {t.freeShip && lines.length > 0 && <div className={`fs-toast ${cheer ? 'pop' : ''}`} role="status">🎉 Yay! Your order gets <b>Free shipping</b></div>}
      <div className="dbody">
        {!lines.length ? <div className="cart-empty">
          <div className="ce-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /><path d="M10 13.5c.6.8 1.2 1.2 2 1.2s1.4-.4 2-1.2" /></svg></div>
          <h3>Your cart is empty</h3>
          <p>Find something you love; pieces you add will wait here.</p>
          {settings.free > 0 && <p className="ce-free">🎁 Free shipping on orders above <b>{fmt(settings.free)}</b></p>}
          <Link className="btn ce-btn" to="/shop" onClick={close}>Start shopping</Link>
          {wish.length > 0 && <Link className="ce-wish" to="/shop?wish=1" onClick={close}>♥ View your wishlist ({wish.length})</Link>}
          <div className="ce-h">Shop by category</div>
          <div className="ce-cats">{sale.cat && <Link to="/shop/offers" onClick={close} className="ce-cat">
              <span className="ce-circle">{offerPic && <img src={offerPic} alt="" loading="lazy" />}</span>
              <span>Offers</span><small>{sale.items.length} piece{sale.items.length === 1 ? '' : 's'}</small>
            </Link>}{settings.cats.map((c) => {
            const ci = settings.catImgs?.[c] || {}, src = ci.img || (products.find((p) => p.cat === c && p.img) || products.find((p) => inCat(p, c) && p.img))?.img
            return <Link key={c} to={`/shop/${c.toLowerCase()}`} onClick={close} className="ce-cat">
              <span className="ce-circle">{src && <img src={src} alt="" loading="lazy" style={{ objectPosition: `${ci.x ?? 50}% ${ci.y ?? 50}%` }} />}</span>
              <span>{c}</span><small>{((n) => `${n} piece${n === 1 ? "" : "s"}`)(products.filter((p) => inCat(p, c)).length)}</small>
            </Link>
          })}</div>
          <a className="ce-help" href={waLink(settings.wa, 'Hi, I need help choosing a piece.')} target="_blank" rel="noopener noreferrer"><WaIcon size={16} />Need help choosing? Chat with us on WhatsApp</a>
        </div>
          : lines.map((l) => (
            <div className="li" key={l.k}><div className="art"><ProductArt p={l.product} /></div>
              <div><b>{l.product.name}</b><div className="cc">{l.v || l.product.cat}</div>
                <div className="q"><button onClick={() => setQty(l.k, l.q - 1)}>−</button><span>{l.q}</span><button onClick={() => setQty(l.k, l.q + 1)}>+</button></div></div>
              <div style={{ textAlign: 'right' }}>{fmt(l.product.price * l.q)}<br /><button className="lnk" onClick={() => setQty(l.k, 0)}>Remove</button></div></div>))}
      </div>
      {!!lines.length && <div className="dfoot">
        <h3 className="dh">Delivery details</h3>
        <div className="f">
          <div className="fld"><input placeholder="Your name *" autoComplete="name" {...f('n')} /><Err k="n" /></div>
          <div className="fld"><input placeholder="Phone *" inputMode="tel" autoComplete="tel" {...f('ph')} /><Err k="ph" /></div>
          <div className="fld w"><input placeholder="Delivery address (house, street, area) *" autoComplete="street-address" {...f('a')} /><Err k="a" /></div>
          <div className="fld"><input placeholder="City *" autoComplete="address-level2" {...f('ci')} /><Err k="ci" /></div>
          <div className="fld"><input placeholder="Pincode *" inputMode="numeric" autoComplete="postal-code" maxLength={7} {...f('pin')} /><Err k="pin" /></div>
          <div className="fld w"><select className={state ? '' : 'ph'} aria-label="State *" value={state} id="f-st" aria-invalid={!!errs.st || undefined} aria-describedby={errs.st ? 'err-st' : undefined}
            onChange={(e) => { setC({ ...c, st: e.target.value }); if (errs.st) setErrs({ ...errs, st: '' }) }}>
            <option value="">State *</option>
            {STATES.map((s) => <option key={s}>{s}</option>)}
          </select><Err k="st" /></div>
        </div>
        {/* Coupon code — hidden for now. To bring it back, uncomment this block and the two lines near the top.
        <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}><input placeholder="Coupon code" value={cp} onChange={(e) => setCp(e.target.value)} style={{ flex: 1 }} /><button className="btn ghost" style={{ padding: '8px 16px' }} onClick={apply}>Apply</button></div>
        {t.note && <div className="cc" style={{ color: 'var(--warn)' }}>{t.note}</div>}
        */}
        {t.discount > 0 && <><div className="row"><span>Subtotal</span><span>{fmt(t.sub)}</span></div><div className="row"><span>Discount ({code})</span><span>−{fmt(t.discount)}</span></div></>}
        <div className="row t"><span>Total</span><span>{fmt(t.total)}{t.freeShip ? '' : ' + shipping'}</span></div>
        <div className="cc" style={{ fontSize: 13 }}>{t.freeShip ? '✓ Free shipping on this order' : settings.free > 0 ? `Free shipping on orders above ${fmt(settings.free)}` : ''}</div>
        {err && <div className="cc" role="alert" style={{ color: 'var(--err)' }}>{err}</div>}
        <button className="btn wa" style={{ width: '100%', marginTop: 10 }} onClick={checkout}><WaIcon size={20} mono />Place order on WhatsApp</button>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}><button className="lnk" onClick={close}>Continue shopping</button><button className="lnk" onClick={clear}>Clear cart</button></div>
      </div>}
    </aside></>)
}
