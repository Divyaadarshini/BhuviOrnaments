import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCatalog } from '../context/CatalogContext'
import { discount, fmtDay } from '../services/catalog'
import { bannerPoppers } from '../services/hearts'
let popped = false // the poppers go off once each time the site is loaded, not on every page change
// Festive sale banner (marigold garland, gold lettering) above the header on every shop page. It appears by itself while an offer from
// Admin → Offers is running and has something in stock, and links to
// the Offers category, or to the whole shop when every product is on sale.
export default function SaleStrip() {
  const { offers, sale } = useCatalog()
  const on = sale.items.filter((p) => p.stock > 0), live = offers.filter((o) => on.some((p) => p.offerId === o.id))
  const strip = useRef(), show = live.length > 0
  const [party, setParty] = useState(() => !popped && !matchMedia('(prefers-reduced-motion: reduce)').matches) // the 🎉 are only there while the confetti flies
  useEffect(() => {
    if (!show || !party) return
    const t = setTimeout(() => { popped = true; bannerPoppers(strip.current) }, 600), end = setTimeout(() => setParty(false), 3900) // let the page settle first
    return () => { clearTimeout(t); clearTimeout(end) }
  }, [show, party])
  if (!show) return null
  // Whole-rupee prices can shift a 30% sale to 31% on a cheap piece; treat a 1-point spread as one discount (the most common).
  const pcts = on.map(discount), top = Math.max(...pcts), same = top - Math.min(...pcts) <= 1, times = (d) => pcts.filter((x) => x === d).length
  const max = same ? pcts.reduce((a, d) => (times(d) > times(a) ? d : a)) : top, one = live.length === 1 ? live[0] : null
  const end = one?.end ? `Ends ${fmtDay(one.end)}` : '', dates = one?.start && one.end ? (one.start === one.end ? `${fmtDay(one.end)} only` : `${fmtDay(one.start)} to ${fmtDay(one.end)}`) : end
  return (
    <Link className="sale-strip" to={sale.to} ref={strip}>
      <span className="garland" aria-hidden="true" />
      <span className="ss-spark a" aria-hidden="true">✦</span><span className="ss-spark b" aria-hidden="true">✧</span><span className="ss-spark c" aria-hidden="true">✦</span><span className="ss-spark d" aria-hidden="true">✧</span>
      {party && <><span className="ss-pop" aria-hidden="true">🎉</span><span className="ss-pop r" aria-hidden="true">🎉</span></>}
      <span className="ss-name"><b>{live.map((o) => o.name).join(' & ')}</b>{dates && <small>{dates}</small>}</span>
      {max > 0 && <span className={`ss-off ${sale.all ? 'all' : ''}`}>{same ? '' : <small>Up to </small>}{max}% off{sale.all && <small> on all products</small>}</span>}
      <em><span>Shop now </span><i aria-hidden="true">→</i></em>
    </Link>)
}
