import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import useStored from '../hooks/useStored'
import { track } from '../services/track'
import { useCatalog } from './CatalogContext'
const Ctx = createContext()
export const useCart = () => useContext(Ctx)
export function CartProvider({ children }) {
  const { products } = useCatalog()
  const [items, setItems] = useStored('bo_cart', []), [wish, setWish] = useStored('bo_wish', [])
  const [code, setCode] = useState(''), [open, setOpen] = useState(false)
  // the piece just added: shown in a small popup under the header's cart icon (the cart itself only opens when that icon is tapped)
  const [added, setAdded] = useState(null)
  const lines = useMemo(() => items.map((i) => ({ ...i, product: products.find((p) => p.id === i.id) })).filter((l) => l.product), [items, products])
  // Totals are worked out in the cart drawer, where the delivery state (for shipping) is known.
  const key = (id, v) => `${id}|${v || ''}`
  const add = (p, v = '', q = 1) => { const k = key(p.id, v); setItems((a) => a.some((i) => i.k === k) ? a.map((i) => i.k === k ? { ...i, q: Math.min(i.q + q, p.stock) } : i) : [...a, { k, id: p.id, v, q: Math.min(q, p.stock) }]); setAdded({ p, t: Date.now() }) }
  const setQty = (k, q) => setItems((a) => a.flatMap((i) => i.k !== k ? [i] : q < 1 ? [] : [{ ...i, q: Math.min(q, products.find((p) => p.id === i.id)?.stock ?? q) }]))
  const toggleWish = (id) => setWish((w) => w.includes(id) ? w.filter((x) => x !== id) : [...w, id])
  const count = lines.reduce((s, l) => s + l.q, 0)
  // Anonymous analytics: +1 when a product enters this browser's cart / wishlist, −1 when it leaves.
  // What is already there when the page opens is not counted again.
  const useDiff = (type, ids) => {
    const prev = useRef(null), key = [...new Set(ids)].sort().join(',')
    useEffect(() => {
      const now = new Set(ids)
      if (prev.current) {
        for (const id of now) if (!prev.current.has(id)) track(type, id, 1)
        for (const id of prev.current) if (!now.has(id)) track(type, id, -1)
      }
      prev.current = now
    }, [key])
  }
  useDiff('cart', items.map((i) => i.id))
  useDiff('wish', wish)
  return <Ctx.Provider value={{ lines, code, setCode, add, setQty, clear: () => { setItems([]); setCode('') }, wish, toggleWish, open, setOpen, count, added, setAdded }}>{children}</Ctx.Provider>
}
