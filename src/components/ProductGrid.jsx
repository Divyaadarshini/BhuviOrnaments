import ProductCard from './ProductCard'
// move: cards say "Move to cart" and leave the wishlist once added (used on the wishlist page)
export default function ProductGrid({ products, empty, move }) {
  return <div className="grid">{products.length ? products.map((p) => <ProductCard key={p.id} p={p} move={move} />) : empty}</div>
}
