import { Link, useNavigate } from 'react-router-dom'
import ProductArt from './ProductArt'
import PriceTag from './PriceTag'
import { useCart } from '../context/CartContext'
import CartButton from './CartButton'
import { heartRain } from '../services/hearts'
export default function ProductCard({ p, move }) {
  const { add, wish, toggleWish } = useCart(), nav = useNavigate(), w = wish.includes(p.id), out = p.stock <= 0
  return (
    <article className="card">
      <Link to={`/product/${p.id}`} className="art" style={{ display: 'block' }}><ProductArt p={p} /></Link>
      {/* only stock labels sit on the photo; sale details are by the price */}
      {out ? <span className="tag out">Sold out</span> : p.stock <= 3 && <span className="tag low">Only {p.stock} left</span>}
      <h3><Link to={`/product/${p.id}`} className="lk">{p.name}</Link></h3>
      <div className="cc">{p.cat}</div>
      <PriceTag p={p} />
      {/* cart button and wishlist heart share one row */}
      <div className="card-acts">
        {move
          // Wishlist page: add to the cart and take it off the wishlist (a piece with options is chosen on its page first)
          ? (out ? <button className="btn" disabled>Sold out</button>
            : p.vars.length ? <button className="btn" onClick={() => nav(`/product/${p.id}?move=1`)}>Choose option</button>
            : <CartButton label="Move to cart" onAdd={() => { add(p); if (w) toggleWish(p.id) }} />)
          : (out ? <button className="btn" disabled>Sold out</button>
            : p.vars.length ? <button className="btn" onClick={() => nav(`/product/${p.id}`)}>Choose option</button>
            : <CartButton onAdd={() => add(p)} />)}
        <button className={`wl ${w ? 'on' : ''}`} onClick={() => { if (!w) heartRain(); toggleWish(p.id) }} aria-label={w ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={w}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
        </button>
      </div>
    </article>
  )
}
