import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { adminApi } from './adminApi'
const Ctx = createContext()
export const useAdmin = () => useContext(Ctx)

// Holds the catalogue being edited. Every update is saved to the live site right away (one save at a
// time, in order). If a save fails, the screen keeps the change and offers to retry.
export function AdminProvider({ children, onLoggedOut }) {
  const [data, setData] = useState(null), [status, setStatus] = useState({ state: 'idle' }), [loadErr, setLoadErr] = useState('')
  const cur = useRef(null), version = useRef(null), queue = useRef(Promise.resolve())
  const load = () => {
    setData(null); setLoadErr('')
    adminApi.load().then(({ data, version: v }) => { cur.current = data; version.current = v; setData(data); setStatus({ state: 'idle' }) }).catch(() => setLoadErr('Could not load the catalogue. Check your connection and reload.'))
  }
  useEffect(load, [])
  const push = () => {
    queue.current = queue.current.then(async () => {
      setStatus({ state: 'saving' })
      try { version.current = await adminApi.save(cur.current, version.current); setStatus({ state: 'saved', at: new Date() }) } catch (e) {
        setStatus({ state: 'error', msg: e.message, conflict: e.status === 409 })
        if (e.status === 401) onLoggedOut?.()
      }
    })
    return queue.current
  }
  const update = (fn) => { const n = fn(cur.current); cur.current = n; setData(n); return push() }
  if (loadErr) return <div className="empty"><p className="er">{loadErr}</p><button className="btn" onClick={load}>Try again</button></div>
  if (!data) return <div className="empty">Loading…</div>
  return <Ctx.Provider value={{ data, update, reload: load, retry: push, status, replace: (d) => update(() => d) }}>{children}</Ctx.Provider>
}

// Small "Saving… / Saved / Couldn't save" note for the admin top bar.
export function SaveStatus() {
  const { status, retry, reload } = useAdmin()
  if (status.state === 'saving') return <span className="sv">Saving…</span>
  if (status.state === 'saved') return <span className="sv ok">✓ Saved, live on the site</span>
  if (status.state === 'error') return <span className="sv er" role="alert">{status.msg} {status.conflict ? <button className="btn ghost" onClick={reload}>Reload</button> : <button className="btn ghost" onClick={retry}>Retry</button>}</span>
  return null
}
