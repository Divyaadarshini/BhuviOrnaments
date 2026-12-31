import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { loadCatalog, applyOffers, indiaDay, offerState } from '../services/catalog'
const Ctx = createContext()
export const useCatalog = () => useContext(Ctx)
// What is on sale right now: `all` = every product has an offer price (the banner then says so);
// otherwise the pieces on sale get their own "Offers" category at /shop/offers.
const saleOf = (products) => {
  const items = products.filter((p) => p.offer), on = items.some((p) => p.stock > 0), all = on && items.length === products.length
  return { on, all, items, cat: on && !all, to: all ? '/shop' : '/shop/offers' }
}
const withSale = (v) => ({ ...v, sale: saleOf(v.products) })
export function CatalogProvider({ children }) {
  const [raw, setRaw] = useState(null), [error, setError] = useState('')
  useEffect(() => { loadCatalog().then(setRaw).catch((e) => setError(e.message)) }, [])
  // Sales start and stop at midnight in India, also on a page that was already open.
  const [day, setDay] = useState(() => indiaDay())
  useEffect(() => {
    const check = () => setDay(indiaDay()), t = setInterval(check, 30000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check) }
  }, [])
  const value = useMemo(() => raw ? withSale({ ready: true, settings: raw.settings, coupons: raw.coupons || {}, offers: (raw.offers || []).filter((o) => offerState(o, day) === 'live'), products: applyOffers(raw.products, raw.offers, day) }) : { ready: false, error }, [raw, error, day])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
