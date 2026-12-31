import { useEffect, useMemo, useState } from 'react'
import { useAdmin } from '../AdminContext'
import { adminApi } from '../adminApi'

// Anonymous shop analytics: counts only, no personal details (see api/_lib/stats.js).
const PERIODS = [[7, '7 days'], [30, '30 days'], [90, '90 days']]
const COLS = [
  ['views', 'Viewers', 'People who opened the product page (once per person per day)'],
  ['wishNow', 'In wishlists now', 'Saved in wishlists right now'],
  ['wishAdds', 'Wishlist adds', 'Times added to a wishlist in this period'],
  ['cartNow', 'In carts now', 'Sitting in shoppers’ carts right now'],
  ['cartAdds', 'Cart adds', 'Times added to a cart in this period'],
  ['orders', 'WhatsApp orders', 'Times included in an order sent on WhatsApp in this period'],
  ['reels', 'Reel taps', '“Watch the reel on Instagram” taps in this period'],
]
const fmtDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
const sumBy = (days, test) => { const o = {}; for (const { c } of days) for (const [k, v] of Object.entries(c)) { const m = test(k); if (m) o[m] = (o[m] || 0) + v } return o }

function Tile({ n, label, sub }) {
  return <div className="an-tile"><b>{n.toLocaleString('en-IN')}</b><span>{label}</span>{sub && <small>{sub}</small>}</div>
}

// Daily visitors: one series, so no legend; hover (or tap) a bar for its exact number.
function VisitorsChart({ days }) {
  const [hover, setHover] = useState(null)
  const vals = days.map((x) => x.c.visitors || 0), max = Math.max(1, ...vals)
  const top = max <= 4 ? 4 : max <= 10 ? 10 : Math.ceil(max / 10) * 10 // round scale so the halfway line is a whole number
  const h = hover ?? vals.length - 1
  return (
    <div className="an-chart">
      <div className="an-chart-h"><b>Visitors per day</b><span>{fmtDay(days[h].d)}: <b>{vals[h]}</b> visitor{vals[h] === 1 ? '' : 's'}</span></div>
      <div className="an-plot" onMouseLeave={() => setHover(null)}>
        <span className="an-grid" style={{ bottom: '100%' }}><i>{top}</i></span>
        <span className="an-grid" style={{ bottom: '50%' }}><i>{Math.round(top / 2)}</i></span>
        {vals.map((v, i) => (
          <button type="button" key={days[i].d} className={`an-bar ${h === i ? 'on' : ''}`} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)}
            aria-label={`${fmtDay(days[i].d)}: ${v} visitors`}><span style={{ height: `${(v / top) * 100}%` }} /></button>))}
      </div>
      <div className="an-axis"><span>{fmtDay(days[0].d)}</span><span>{fmtDay(days[Math.floor(days.length / 2)].d)}</span><span>{fmtDay(days.at(-1).d)}</span></div>
    </div>)
}

// Link for team members who don't have the admin login: opening it leaves their browser out of the counts.
function TeamLink() {
  const url = `${location.origin}/dont-count-me`, [msg, setMsg] = useState('')
  const copy = async () => { try { await navigator.clipboard.writeText(url); setMsg('Copied') } catch { setMsg('Press and hold the link to copy it') } }
  return (
    <div className="an-card">
      <h3>“Don’t count me” link for your team</h3>
      <p className="cc" style={{ marginTop: 0 }}>For people without the admin login. They open it once in each browser they use, and their shop visits are left out. It gives no admin access. Share it only with your team: a shopper who opens it is left out too.</p>
      <div className="bar2" style={{ flexWrap: 'wrap', marginBottom: 0 }}><input readOnly aria-label="Don’t count me link" value={url} onFocus={(e) => e.target.select()} style={{ flex: '1 1 220px', maxWidth: 420 }} />
        <button type="button" className="btn ghost" onClick={copy}>Copy link</button><span className="ok" role="status">{msg}</span></div>
    </div>)
}

function BarList({ title, rows, empty }) {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  return (
    <div className="an-card">
      <h3>{title}</h3>
      {!rows.length ? <p className="cc">{empty}</p> : rows.map(([label, n]) => (
        <div key={label} className="an-row"><span className="an-row-l">{label}</span><span className="an-row-bar"><i style={{ width: `${(n / max) * 100}%` }} /></span><b>{n}</b></div>))}
    </div>)
}

export default function Analytics() {
  const { data } = useAdmin(), P = data.products
  const [days, setDays] = useState(30), [res, setRes] = useState(null), [err, setErr] = useState(''), [sort, setSort] = useState('views'), [q, setQ] = useState(''), [all, setAll] = useState(false)
  const load = () => { setErr(''); adminApi.analytics(days).then(setRes).catch((e) => setErr(e.message)) }
  useEffect(load, [days])

  const view = useMemo(() => {
    if (!res?.configured) return null
    const d = res.days, tot = (k) => d.reduce((s, x) => s + (x.c[k] || 0), 0)
    const pick = (pre) => sumBy(d, (k) => k.startsWith(pre) && k.slice(pre.length))
    const v = pick('v:'), wa = pick('wa:'), ca = pick('ca:'), o = pick('o:'), r = pick('r:')
    const now = res.now || {}, nowOf = (pre, id) => Math.max(0, now[pre + id] || 0)
    const rows = P.map((p) => ({ p, views: v[p.id] || 0, wishNow: nowOf('w:', p.id), wishAdds: wa[p.id] || 0, cartNow: nowOf('c:', p.id), cartAdds: ca[p.id] || 0, orders: o[p.id] || 0, reels: r[p.id] || 0 }))
    const known = new Set(data.settings.cats.map((c) => c.toLowerCase()))
    const cats = Object.entries(pick('cat:')).map(([k, n]) => [data.settings.cats.find((c) => c.toLowerCase() === k) || k, n]).filter(([k]) => known.has(k.toLowerCase())).sort((a, b) => b[1] - a[1])
    const searches = Object.entries(pick('s:')).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, n]) => [k.replace(/\b\w/g, (m) => m.toUpperCase()), n])
    return {
      tiles: { visitors: tot('visitors'), views: Object.values(v).reduce((a, b) => a + b, 0), wish: Object.values(wa).reduce((a, b) => a + b, 0), cart: Object.values(ca).reduce((a, b) => a + b, 0), orders: tot('orders'), wa: tot('wa'), ig: tot('ig') },
      today: d.at(-1).c.visitors || 0, rows, cats, searches,
    }
  }, [res, P, data.settings.cats])

  if (err) return <><h2>Analytics</h2><p className="er">{err}</p><button className="btn ghost" onClick={load}>Try again</button></>
  if (!res) return <><h2>Analytics</h2><p className="cc">Loading…</p></>

  const shown = view && view.rows
    .filter((r) => !q || r.p.name.toLowerCase().includes(q.toLowerCase()))
    .filter((r) => all || COLS.some(([k]) => r[k] > 0))
    .sort((a, b) => b[sort] - a[sort] || b.views - a.views)
  return (<>
    <div className="bar2 an-top">
      <h2>Analytics</h2>
      <div className="an-seg" role="group" aria-label="Period">{PERIODS.map(([n, l]) => <button key={n} type="button" className={days === n ? 'on' : ''} onClick={() => setDays(n)}>{l}</button>)}</div>
      <button className="btn ghost" onClick={load}>Refresh</button>
    </div>
    <p className="an-privacy">🔒 Anonymous counts only. No cookies, no names, phone numbers, addresses or IP addresses are collected, and nothing links a count to a person. Visitors whose browser asks not to be tracked are not counted, and neither is any browser that has signed in to this admin (even after you log out) or opened the team link below. Sign in once in each browser you use, on your phone too, to keep your own shop visits out.</p>

    {!res.configured ? <div className="an-card an-setup">
      <h3>Turn on analytics</h3>
      <p>Counts need a small database to live in. In Vercel, open your project → <b>Storage</b> → <b>Create Database</b> → <b>Upstash for Redis</b> (free plan) → connect it to this project for Production and Preview, then <b>redeploy</b>. Counting starts from then; nothing earlier can be recovered.</p>
    </div> : <>
      <div className="an-tiles">
        <Tile n={view.tiles.visitors} label="Visitors" sub={`${view.today} today`} />
        <Tile n={view.tiles.views} label="Product views" />
        <Tile n={view.tiles.wish} label="Wishlist adds" />
        <Tile n={view.tiles.cart} label="Cart adds" />
        <Tile n={view.tiles.orders} label="WhatsApp orders" sub="order taps" />
        <Tile n={view.tiles.wa + view.tiles.ig} label="Chats started" sub={`${view.tiles.wa} WhatsApp · ${view.tiles.ig} Instagram`} />
      </div>
      <VisitorsChart days={res.days} />

      <div className="an-card">
        <div className="bar2" style={{ flexWrap: 'wrap', marginTop: 0 }}>
          <h3 style={{ margin: 0, marginRight: 'auto' }}>Products</h3>
          <input placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 220 }} />
          <label className="l" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show products with no activity</label>
        </div>
        <div className="sc"><table className="an-table">
          <thead><tr><th>Product</th>{COLS.map(([k, l, tip]) => <th key={k} title={tip}><button type="button" className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>{l}{sort === k ? ' ▾' : ''}</button></th>)}</tr></thead>
          <tbody>
            {shown.map((r) => <tr key={r.p.id}>
              <td><span className="an-prod">{r.p.img ? <img src={r.p.img} alt="" /> : <i />}<span>{r.p.name}<small className="cc">{r.p.cat}</small></span></span></td>
              {COLS.map(([k]) => <td key={k} className={r[k] ? '' : 'zero'}>{r[k]}</td>)}
            </tr>)}
            {!shown.length && <tr><td colSpan={COLS.length + 1} className="cc">No activity yet in this period.</td></tr>}
          </tbody>
        </table></div>
        <p className="cc an-note">“Now” columns count browsers where the piece is saved right now; they can drift slightly if shoppers clear their browser. “WhatsApp orders” counts taps on the order buttons, not confirmed orders.</p>
      </div>

      <div className="an-two">
        <BarList title="Categories viewed" rows={view.cats} empty="No category visits yet." />
        <BarList title="Top searches" rows={view.searches} empty="No searches yet. Only the shop's own keywords are counted, never what people type freely." />
      </div>
    </>}
    <TeamLink />
  </>)
}
