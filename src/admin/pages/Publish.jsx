import { useState } from 'react'
import { useAdmin } from '../AdminContext'
import { adminApi } from '../adminApi'
import { ask } from '../ui'
export default function Publish() {
  const { data, replace, reload } = useAdmin(), [txt, setTxt] = useState(JSON.stringify(data, null, 2)), [msg, setMsg] = useState('')
  const load = async () => {
    let d
    try { d = JSON.parse(txt) } catch { return setMsg('Invalid JSON') }
    if (!Array.isArray(d.products) || !d.settings) return setMsg('That does not look like a catalogue.')
    if (await ask({ title: 'Replace the whole live catalogue?', text: `Everything on the website (${data.products.length} products now) is replaced with this copy (${d.products.length} products). Customers see it straight away.`, yes: 'Replace catalogue' })) { replace(d); setMsg('Loaded and saving…') }
  }
  return (<><h2>Backup</h2><p>Every change you make in admin is saved and goes live on the site straight away. Use this page to keep a copy of the catalogue, or to restore one.</p>
    <div className="bar2" style={{ flexWrap: 'wrap' }}><button className="btn" onClick={() => adminApi.download(data)}>Download catalog.json</button>
      <button className="btn ghost" onClick={() => { navigator.clipboard?.writeText(txt); setMsg('Copied') }}>Copy JSON</button>
      <button className="btn ghost" onClick={reload}>Reload from the live site</button><span className="ok">{msg}</span></div>
    <textarea rows="14" value={txt} onChange={(e) => setTxt(e.target.value)} />
    <div className="bar2"><button className="btn dng" onClick={load}>Restore this JSON to the live site</button></div></>)
}
