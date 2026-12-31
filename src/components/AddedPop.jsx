import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useCart } from '../context/CartContext'

// Small "Added to cart" popup that hangs from the header's cart icon for a few seconds.
// The cart itself stays closed; it opens from "View cart" here or from the cart icon.
export default function AddedPop({ anchor }) {
  const { added, setAdded, setOpen, count } = useCart()
  const [pos, setPos] = useState(null), hover = useRef(false), leftAt = useRef(0)

  // place the popup just under the cart icon, kept inside the screen, with its arrow pointing at the icon
  useLayoutEffect(() => {
    if (!added) return
    const place = () => {
      const r = anchor.current?.getBoundingClientRect(); if (!r) return
      const W = Math.min(320, innerWidth - 24), mid = r.left + r.width / 2
      const left = Math.max(12, Math.min(mid - W + 34, innerWidth - 12 - W))
      setPos({ top: r.bottom + 10, left, width: W, arrow: Math.max(16, Math.min(W - 16, mid - left)) })
    }
    place(); addEventListener('resize', place); return () => removeEventListener('resize', place)
  }, [added?.t])

  // hide after a few seconds (not while the pointer is on it)
  useEffect(() => {
    if (!added) return
    const t = setInterval(() => { if (!hover.current && Date.now() - Math.max(added.t, leftAt.current) > 3800) setAdded(null) }, 300)
    return () => clearInterval(t)
  }, [added?.t])

  if (!added || !pos) return null
  const { p } = added
  return (
    <div className="added-pop" role="status" key={added.t} style={{ top: pos.top, left: pos.left, width: pos.width, '--ax': `${pos.arrow}px` }}
      onMouseEnter={() => { hover.current = true }} onMouseLeave={() => { hover.current = false; leftAt.current = Date.now() }}>
      <button type="button" className="ap-x" aria-label="Close" onClick={() => setAdded(null)}>✕</button>
      <div className="ap-row">
        {p.img ? <img src={p.img} alt="" /> : <i className="ap-ph" />}
        <div className="ap-tx">
          <b><span className="ap-ok" aria-hidden="true">✓</span> Added to your cart</b>
          <span className="ap-name">{p.name}</span>
        </div>
      </div>
      <div className="ap-acts">
        <span className="ap-n">{count} item{count === 1 ? '' : 's'} in cart</span>
        <button type="button" className="ap-view" onClick={() => { setAdded(null); setOpen(true) }}>View cart →</button>
      </div>
    </div>
  )
}
