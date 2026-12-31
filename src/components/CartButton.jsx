import { useEffect, useRef, useState } from 'react'

// Gold pill "Add to cart" with a round cart badge. On tap the badge rolls to the right end,
// "Added" appears, and only then is the piece added (which opens the cart), so the shopper sees it happen.
const CartIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 4h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.2" />
    <circle cx="9.5" cy="19.2" r="1.4" /><circle cx="17" cy="19.2" r="1.4" />
  </svg>
)

export default function CartButton({ label = 'Add to cart', onAdd, className = '' }) {
  const [state, setState] = useState(''), timers = useRef([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const click = () => {
    if (state) return
    const slow = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    setState('go')
    timers.current = [
      setTimeout(() => { setState('done'); onAdd() }, slow ? 0 : 560),
      setTimeout(() => setState(''), slow ? 1200 : 2000),
    ]
  }
  return (
    <button type="button" className={`btn cart ${state} ${className}`} onClick={click}>
      <span className="cart-ic"><CartIcon /></span>
      <span className="cart-tx" aria-live="polite">{state === 'done' ? 'Added' : label}</span>
    </button>
  )
}
