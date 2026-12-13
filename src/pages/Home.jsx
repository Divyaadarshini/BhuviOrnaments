import { Link } from 'react-router-dom'
import { useCatalog } from '../context/CatalogContext'
import Section from '../components/Section'
import ProductGrid from '../components/ProductGrid'
import ProductArt from '../components/ProductArt'
import { WaIcon, IgIcon } from '../components/SocialIcons'
import { waLink } from '../services/whatsapp'
import { inCat } from '../services/categories'
const TRUST = [['Quality jewellery', 'Checked piece by piece'], ['Secure packaging', 'Padded, tamper-safe boxes'], ['Easy WhatsApp ordering', 'No account or card needed'], ['Shipping across India', 'Delivered in 4–7 days'], ['Customer support', 'We reply within hours']]
export default function Home() {
  const { products, settings, offers } = useCatalog()
  return (<>
    <div className="hero"><img src="/images/banner.jpeg" alt="Bhuvi Ornaments — jewellery for every you" /></div>
    <div className="intro"><h1>Rooted in South India.</h1><p>Curated for moments that matter.</p>
      <div className="intro-acts"><Link className="btn" to="/shop">Shop now</Link><a className="btn ghost" href="#categories">Explore collection</a></div></div>
    <Section title="Shop by category" id="categories">
      <div className="cats">{settings.cats.map((c) => {
        // Image chosen in Admin → Categories, or else the newest product in the category; x/y move it inside the circle.
        const ci = settings.catImgs?.[c] || {}, auto = products.find((p) => p.cat === c) || products.find((p) => inCat(p, c)), src = ci.img || auto?.img
        return <Link key={c} to={`/shop/${c.toLowerCase()}`} className="cat lk"><div className="art">
          {src ? <img src={src} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${ci.x ?? 50}% ${ci.y ?? 50}%` }} /> : <ProductArt p={auto || { id: c, name: c, cat: c }} />}
        </div><span>{c}</span></Link>
      })}</div></Section>
    {offers.map((o) => { const ps = products.filter((p) => p.offer === o.name); return ps.length ? <Section key={o.id} title={o.name} aside="Special prices for a limited time"><ProductGrid products={ps.slice(0, 8)} /></Section> : null })}
    <Section title="New arrivals"><div className="home-grid"><ProductGrid products={products.filter((p) => p.isNew).slice(0, 8)} /></div></Section>
    {products.some((p) => p.best) && <Section title="Best sellers"><div className="home-grid"><ProductGrid products={products.filter((p) => p.best).slice(0, 8)} /></div></Section>}
    <section className="band"><div className="wrap trust">{TRUST.map(([a, b]) => <div key={a}><h3>{/whatsapp/i.test(a) && <WaIcon size={18} />} {a}</h3><p>{b}</p></div>)}</div></section>
    <section id="about" className="about-sec"><div className="wrap about">
      <div className="about-tx">
        <span className="eyebrow">Our story</span>
        <h2>About Bhuvi Ornaments</h2>
        <div className="flourish" aria-hidden="true"><span>✦</span></div>
        <p>Bhuvi Ornaments began with a simple idea: everyone deserves jewellery that feels like theirs.</p>
        <p>Our pieces draw on South Indian temple work, pearls and soft gold tones, for festivals, weddings and every day in between.</p>
        <Link className="btn" to="/shop">Explore the collection</Link>
      </div>
    </div></section>
    <section className="cta"><div className="wrap"><div className="cta-card">
      <div className="cta-pics" aria-hidden="true">{products.filter((p) => p.img).slice(0, 3).map((p) => <img key={p.id} src={p.img} alt="" loading="lazy" />)}</div>
      <span className="eyebrow">We're here to help</span>
      <h2>Found something you love?</h2>
      <p>Message us to ask about a piece, a colour, or a custom set. We usually reply within a few hours.</p>
      <div className="cta-acts">
        <a className="btn wa" target="_blank" rel="noopener noreferrer" href={waLink(settings.wa, 'Hi, I would like to know more about your jewellery.')}><WaIcon size={20} mono />Chat on WhatsApp</a>
        {settings.ig && <a className="btn cta-ig" target="_blank" rel="noopener noreferrer" href={`https://ig.me/m/${settings.ig}`}><IgIcon size={20} />Message on Instagram</a>}
      </div>
    </div></div></section>
  </>)
}
