import { useState } from 'react'
import { useAdmin } from './AdminContext'
import { adminApi } from './adminApi'
import { Modal } from './ui'
import { fmt } from '../services/catalog'

const LABEL = { name: 'Name', cat: 'Category', desc: 'Description', price: 'Price', stock: 'Stock' }
const say = ({ field, from, to }) => field === 'stock' ? 'Marked sold out, because the caption says so' : field === 'desc' ? 'Description replaced' : `${LABEL[field]}: ${field === 'price' ? `${fmt(from)} → ${fmt(to)}` : `${from} → ${to}`}`
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`
const Post = ({ href }) => <a href={href} target="_blank" rel="noreferrer">View post</a>

// "Import from Instagram": first shows what is new or different, then imports only what is ticked.
// The work happens on the server (api/_lib/instagram.js), with the same rules as scripts/import-instagram.mjs.
export default function InstagramImport() {
  const { status, reload } = useAdmin()
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(''), [err, setErr] = useState('')
  const [plan, setPlan] = useState(null), [on, setOn] = useState(new Set()), [done, setDone] = useState(null), [ran, setRan] = useState(false)

  const check = async () => {
    setOpen(true); setBusy('Checking Instagram…'); setErr(''); setPlan(null); setDone(null)
    try {
      const p = await adminApi.instagram()
      setPlan(p); setOn(new Set([...(p.added || []), ...(p.changed || [])].map((x) => x.igId)))
    } catch (e) { setErr(e.status === 0 ? 'No internet connection.' : e.message) } finally { setBusy('') }
  }
  const run = async () => {
    setBusy('Importing. Keep this page open…'); setErr(''); setRan(true)
    try { setDone(await adminApi.instagram([...on])) } catch (e) {
      setPlan(null)
      setErr(e.status === 0 || e.status >= 500 ? `${e.status === 0 ? 'The connection was lost' : e.message}. Close this box to see what was imported, then try again if something is missing.` : e.message)
    } finally { setBusy('') }
  }
  // After an import the catalogue on the server is newer than the one on screen, so load it again.
  const close = () => { if (busy) return; setOpen(false); if (ran) reload() }
  const toggle = (id) => setOn((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const tick = (x, text) => <label><input type="checkbox" checked={on.has(x.igId)} disabled={!!busy} onChange={() => toggle(x.igId)} /><span>{x.name}<small className="cc">{text}</small></span>{x.ig && <Post href={x.ig} />}</label>
  const nothing = plan?.configured && !plan.added.length && !plan.changed.length

  return (<>
    <button className="btn ghost" onClick={check} disabled={status.state === 'saving' || status.state === 'error'}>Import from Instagram</button>
    {open && <Modal onClose={close}><div className="ig">
      <h2>Import from Instagram</h2>
      {done ? <>
        <p className="ok" role="status">✓ Added {count(done.added, 'product')}{done.changed > 0 && ` and updated ${done.changed}`}. {done.added + done.changed > 0 && 'Live on the site.'}</p>
        {done.failed.length > 0 && <p className="er">The photo could not be fetched for: {done.failed.join(', ')}. These were left out; import again to retry them.</p>}
      </> : plan && !plan.configured ? <>
        <p>The website isn't connected to Instagram yet. In Vercel, open the project, then Settings → Environment Variables, and add:</p>
        <ul>{plan.missing.map((m) => <li key={m}><code>{m}</code></li>)}</ul>
        <p className="cc">Copy the values from the lines with the same names in the .env file on your computer, then redeploy.</p>
      </> : plan && <>
        {nothing && <p>Nothing new. All {plan.posts} posts were checked and the shop is up to date.</p>}
        {plan.added.length > 0 && <><h3>{count(plan.added.length, 'new product')}</h3><ul className="ig-list">{plan.added.map((x) => <li key={x.igId}>{tick(x, `${x.cat} · ${fmt(x.price)}${x.stock ? '' : ' · Sold out'}`)}</li>)}</ul></>}
        {plan.changed.length > 0 && <><h3>{count(plan.changed.length, 'change')} to products already in the shop</h3>
          <p className="cc">These replace what is set in admin now. Untick any you want to keep as they are.</p>
          <ul className="ig-list">{plan.changed.map((x) => <li key={x.igId}>{tick(x, x.changes.map(say).join(' · '))}</li>)}</ul></>}
        {plan.needsPrice.length > 0 && <><h3>{count(plan.needsPrice.length, 'post')} without a price</h3>
          <p className="cc">These can't be imported yet. Write the price in the Instagram caption, such as ₹199, and check again.</p>
          <ul className="ig-list">{plan.needsPrice.map((x) => <li key={x.ig}><div className="ig-row"><span>{x.name}</span><Post href={x.ig} /></div></li>)}</ul></>}
      </>}
      {busy && <p role="status">{busy}</p>}{err && <p className="er" role="alert">{err}</p>}
      <div className="bar2">
        {plan?.configured && !nothing && !done && <button className="btn" disabled={!!busy || !on.size} onClick={run}>Import {on.size} to the live shop</button>}
        {err && !plan && <button className="btn" onClick={check}>Check again</button>}
        <button className="btn ghost" disabled={!!busy} onClick={close}>{done || nothing ? 'Done' : 'Close'}</button>
      </div></div></Modal>}
  </>)
}
