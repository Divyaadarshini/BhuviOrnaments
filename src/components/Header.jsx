import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { useCatalog } from '../context/CatalogContext'
import { waLink } from '../services/whatsapp'
import { buildIndex, suggest } from '../services/searchIndex'
import { WaIcon, IgIcon } from './SocialIcons'
import { track } from '../services/track'
import AddedPop from './AddedPop'
import { fmt } from '../services/catalog'

const I = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, 'aria-hidden': true }
const SearchIcon = () => <svg {...I}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
const HeartIcon = () => <svg {...I}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
const BagIcon = () => <svg {...I}><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>
// Small line icons for the phone menu
const HomeIcon = () => <svg {...I}><path d="M4 11 12 4l8 7" /><path d="M6 10v10h12V10" /></svg>
const GemIcon = () => <svg {...I}><path d="M6 4h12l3 5-9 11L3 9z" /><path d="M3 9h18M9 4l3 16 3-16" /></svg>
const GridIcon = () => <svg {...I}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>
const LeafIcon = () => <svg {...I}><path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15" /><path d="M5 19 13 11" /></svg>
const MENU = [
  ['/', 'Home', 'Welcome to Bhuvi', HomeIcon, true],
  ['/shop', 'Shop all', 'Every piece in one place', GemIcon],
  ['/#categories', 'Categories', 'Necklaces, earrings & more', GridIcon],
  ['/#about', 'Our story', 'Rooted in South India', LeafIcon],
]
const DEFAULT_MESSAGES = ['Free shipping on orders above ₹599', 'Easy ordering on WhatsApp', 'Shipping across India']

// Thin strip of messages that scrolls sideways without a break (settings.announce, editable in admin).
// The messages are repeated until one copy is wider than the screen, then that copy is doubled and the
// strip slides by exactly one copy, so the end of one copy always meets the start of the next.
function Announce() {
  const { settings, products } = useCatalog(), msgs = settings.announce?.length ? settings.announce : DEFAULT_MESSAGES
  const one = useRef(), [reps, setReps] = useState(1)
  useEffect(() => {
    // with reduced motion the repeats are hidden, so measuring them would keep adding more forever
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const fit = () => { const w = one.current?.scrollWidth / reps; if (w) setReps(Math.max(1, Math.ceil((window.innerWidth + 50) / w))) }
    fit(); window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit)
  }, [reps, msgs.join('|')])
  const copy = Array.from({ length: reps }, () => msgs).flat()
  const row = (hidden) => copy.map((m, i) => { const hl = /free shipping/i.test(m); return <span key={i} className={hl ? 'hl' : undefined} aria-hidden={hidden || i >= msgs.length || undefined}>{hl ? <b>{m}</b> : <em className="am">{/whatsapp/i.test(m) && <WaIcon size={16} />}{/instagram/i.test(m) && <IgIcon size={16} />}{m}</em>}</span> })
  return (
    <div className="announce" role="region" aria-label="Offers">
      <div className="announce-track" style={{ animationDuration: `${copy.length * 7}s` }}>
        <div className="announce-copy" ref={one}>{row(false)}</div>
        <div className="announce-copy" aria-hidden="true">{row(true)}</div>
      </div>
    </div>)
}

export default function Header() {
  const { settings, products, sale } = useCatalog(), { count, wish, setOpen, added, setAdded } = useCart(), cartBtn = useRef(), [bump, setBump] = useState(false), [menu, setMenu] = useState(false), [q, setQ] = useState(''), [srch, setSrch] = useState(false), nav = useNavigate(), box = useRef(), pinY = useRef(null)
  // the cart icon hops when a piece is added
  useEffect(() => { if (!added) return; setBump(true); const t = setTimeout(() => setBump(false), 650); return () => clearTimeout(t) }, [added?.t])
  // search suggestions (keywords and products) shown under the search box while it has focus
  const index = useMemo(() => buildIndex(products, settings), [products, settings])
  const [focus, setFocus] = useState(false), [hi, setHi] = useState(-1)
  const sug = useMemo(() => suggest(index, products, q), [index, products, q])
  const flat = [...sug.terms.map((t) => t.to), ...sug.items.map((p) => `/product/${p.id}`)]
  const done = () => { setMenu(false); setSrch(false); setFocus(false); setHi(-1); box.current?.blur() }
  const open = (to) => { nav(to); setQ(''); done() }
  const go = (e) => { e.preventDefault(); if (hi >= 0 && flat[hi]) { if (hi < sug.terms.length) track('search', sug.terms[hi].label); return open(flat[hi]) } if (!q.trim()) return; const known = index.find((t) => t.label.toLowerCase() === q.trim().toLowerCase()); if (known) track('search', known.label); nav(`/shop?q=${encodeURIComponent(q.trim())}`); done() }
  // Hold the page still while typing. Some browsers (Safari on Mac and iPhone) scroll the page to the top on
  // each keystroke when the search box sits in the pinned header; undo any such jump straight after it happens.
  const holdPage = () => {
    if (pinY.current == null) return
    const y = pinY.current
    requestAnimationFrame(() => { if (Math.abs(window.scrollY - y) > 2) window.scrollTo({ top: y, behavior: 'instant' }) })
    setTimeout(() => { if (pinY.current === y && Math.abs(window.scrollY - y) > 2) window.scrollTo({ top: y, behavior: 'instant' }) }, 60)
  }
  // If the visitor scrolls the page themselves while the box is open, follow that new position.
  useEffect(() => {
    if (!focus) return
    let userAt = 0
    const mark = () => { userAt = Date.now() }
    const onScroll = () => { if (pinY.current != null && Date.now() - userAt < 400) pinY.current = window.scrollY }
    const opts = { passive: true }
    window.addEventListener('wheel', mark, opts); window.addEventListener('touchmove', mark, opts); window.addEventListener('scroll', onScroll, opts)
    return () => { window.removeEventListener('wheel', mark); window.removeEventListener('touchmove', mark); window.removeEventListener('scroll', onScroll) }
  }, [focus])
  const keys = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, flat.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, -1)) }
    else if (e.key === 'Escape') done()
  }
  // preventScroll: the header is always on screen, so focusing the box must not scroll the page
  useEffect(() => { if (srch) { pinY.current = window.scrollY; box.current?.focus({ preventScroll: true }); setFocus(true) } }, [srch])
  useEffect(() => setHi(-1), [q])
  return (
    <header className={menu ? 'menu-open' : ''}>
      <div className={`wrap bar ${srch ? 'searching' : ''}`}>
        <Link className="logo" to="/"><img src="/images/logo.png" alt="" /><span className="logo-tx"><b>Bhuvi Ornaments</b><small>Jewellery for every you</small></span></Link>
        <nav className={menu ? 'open' : ''} onClick={(e) => e.target.closest('a') && setMenu(false)}>
          {MENU.map(([to, label, sub, Icon, end]) => {
            const inner = <><span className="nl-ic"><Icon /></span><span className="nl-tx"><b>{label}</b><small>{sub}</small></span><span className="nl-go" aria-hidden="true">›</span></>
            return to.includes('#') ? <Link key={to} className="nl" to={to}>{inner}</Link> : <NavLink key={to} className="nl" to={to} end={end}>{inner}</NavLink>
          })}
          {/* phone menu only: quick category links and contact buttons */}
          <div className="nav-extra">
            <div className="nav-h">Shop by category</div>
            <div className="nav-cats">{sale.cat && <Link className="offers" to="/shop/offers">Offers</Link>}{settings.cats.map((c) => <Link key={c} to={`/shop/${c.toLowerCase()}`}>{c}</Link>)}</div>
            <div className="nav-contact">
              <a href={waLink(settings.wa, 'Hi, I would like to know more about your jewellery.')} target="_blank" rel="noopener noreferrer"><WaIcon size={17} />WhatsApp us</a>
              {settings.ig && <a href={`https://ig.me/m/${settings.ig}`} target="_blank" rel="noopener noreferrer"><IgIcon size={17} />Instagram</a>}
            </div>
          </div>
        </nav>
        <form className="srch" role="search" onSubmit={go}>
          <span className="srch-ic"><SearchIcon /></span>
          <input ref={box} type="search" value={q} onChange={(e) => { setQ(e.target.value); holdPage() }} onMouseDown={(e) => { if (document.activeElement !== e.currentTarget) { e.preventDefault(); e.currentTarget.focus({ preventScroll: true }) } }}
            onFocus={() => { setFocus(true); pinY.current = window.scrollY; holdPage() }} onBlur={() => { pinY.current = null; setTimeout(() => setFocus(false), 150) }} onKeyDown={keys}
            placeholder="Search jewellery" aria-label="Search" autoComplete="off" role="combobox" aria-expanded={focus && flat.length > 0} aria-controls="sugg" />
          {focus && (sug.terms.length > 0 || sug.items.length > 0 || q.trim()) && (
            <div className="sugg" id="sugg" role="listbox" onMouseDown={(e) => e.preventDefault()}>
              {sug.terms.length > 0 && <div className="sugg-h">{q.trim() ? 'Suggestions' : 'Popular searches'}</div>}
              {sug.terms.map((t, i) => (
                <button type="button" key={t.to} role="option" aria-selected={hi === i} className={`sugg-t ${hi === i ? 'on' : ''}`} onClick={() => { track('search', t.label); open(t.to) }}>
                  <SearchIcon /><span><b>{t.label}</b>{t.sub && <small> in {t.sub}</small>}</span><em>{t.n}</em>
                </button>))}
              {sug.items.length > 0 && <div className="sugg-h">Products</div>}
              {sug.items.map((p, i) => { const k = sug.terms.length + i; return (
                <button type="button" key={p.id} role="option" aria-selected={hi === k} className={`sugg-p ${hi === k ? 'on' : ''}`} onClick={() => open(`/product/${p.id}`)}>
                  {p.img ? <img src={p.img} alt="" /> : <span className="sugg-ph" />}<span>{p.name}<small>{p.cat}</small></span><em>{fmt(p.price)}</em>
                </button>) })}
              {q.trim() && !sug.terms.length && !sug.items.length && <div className="sugg-none">No matches. Press Enter to search everything for “{q.trim()}”.</div>}
              {q.trim() && (sug.terms.length > 0 || sug.items.length > 0) && <button type="submit" className="sugg-all">See all results for “{q.trim()}”</button>}
            </div>)}
          <button type="button" className="srch-x" onClick={() => setSrch(false)} aria-label="Close search">✕</button>
        </form>
        <div className="icons">
          <button className="ic srch-btn" onClick={() => { setSrch(true); setMenu(false) }} aria-label="Search"><SearchIcon /></button>
          <Link className="ic lk ic-wish" to="/shop?wish=1" aria-label={`Wishlist, ${wish.length} saved`}><HeartIcon />{wish.length > 0 && <span className="cnt">{wish.length}</span>}</Link>
          <button ref={cartBtn} className={`ic ic-cart ${bump ? 'bump' : ''}`} onClick={() => { setAdded(null); setOpen(true) }} aria-label={`Cart, ${count} items`}><BagIcon /><span className="ct">Cart</span>{count > 0 && <span className="cnt">{count}</span>}</button>
          <button className="ic" id="burger" onClick={() => setMenu(!menu)} aria-label={menu ? 'Close menu' : 'Menu'} aria-expanded={menu}>{menu ? '✕' : '☰'}</button>
        </div>
      </div>
      {!menu && <Announce />}
      <AddedPop anchor={cartBtn} />
    </header>
  )
}
