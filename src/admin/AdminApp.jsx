import { useEffect, useState } from 'react'
import { NavLink, Routes, Route } from 'react-router-dom'
import { adminApi } from './adminApi'
import { markOwner } from '../services/track'
import { AdminProvider, SaveStatus } from './AdminContext'
import Products from './pages/Products'
import Categories from './pages/Categories'
import Offers from './pages/Offers'
import Coupons from './pages/Coupons'
import Settings from './pages/Settings'
import Publish from './pages/Publish'
import Analytics from './pages/Analytics'
import { AskHost } from './ui'
import './admin.css'
export default function AdminApp() {
  const [ok, setOk] = useState(adminApi.isAuthed()), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { if (ok) markOwner() }, [ok]) // signed in: leave this browser out of the shop's analytics from now on
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    try { await adminApi.login(pw); setPw(''); setOk(true) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  if (!ok) return (
    <form onSubmit={go} style={{ maxWidth: 340, margin: '20vh auto', padding: 20, textAlign: 'center' }}>
      <meta name="robots" content="noindex" /><h1>Bhuvi admin</h1><p className="cc">Enter the admin passcode</p>
      <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
      <p className="er" style={{ minHeight: 24 }}>{err}</p><button className="btn" style={{ width: '100%' }} disabled={busy}>{busy ? 'Checking…' : 'Log in'}</button></form>)
  const tabs = [['/admin', 'Products', true], ['/admin/categories', 'Categories'], ['/admin/analytics', 'Analytics'], ['/admin/offers', 'Offers'], ['/admin/coupons', 'Coupons'], ['/admin/settings', 'Settings'], ['/admin/publish', 'Backup']]
  const out = () => { adminApi.logout(); setOk(false) }
  return (
    <AdminProvider onLoggedOut={() => setErr('Your login expired. Log in again; your last change was not saved.')}>
      <div className="adm"><div className="adm-top"><div className="wrap"><h2>Bhuvi admin</h2>
        {tabs.map(([to, l, end]) => <NavLink key={to} to={to} end={end}>{l}</NavLink>)}
        <button className="btn ghost" onClick={out}>Log out</button></div>
        <div className="wrap adm-status"><SaveStatus />{err && <span className="sv er">{err} <button className="btn ghost" onClick={out}>Log in</button></span>}</div></div>
        <div className="wrap" style={{ padding: '20px 20px 60px' }}>
          <Routes><Route index element={<Products />} /><Route path="categories" element={<Categories />} /><Route path="analytics" element={<Analytics />} /><Route path="offers" element={<Offers />} /><Route path="coupons" element={<Coupons />} /><Route path="settings" element={<Settings />} /><Route path="publish" element={<Publish />} /></Routes>
        </div></div>
      <AskHost />
    </AdminProvider>)
}
