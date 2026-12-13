import { useEffect, useState } from 'react'

export const Modal = ({ children, onClose }) => <div className="adm-m" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div>{children}</div></div>
export const Field = ({ label, full, children }) => <div className={full ? 'full' : ''}><label className="l">{label}</label>{children}</div>

// "Are you sure?" box used before anything is deleted or replaced. `ask(...)` resolves to true only when
// the red button is pressed; Cancel, Esc, or a tap outside the box all keep things as they are.
// Pass no: null for a plain notice with a single OK button.
let openAsk = null
export const ask = ({ title, text = '', yes = 'Delete', no = 'Cancel', danger = true }) =>
  new Promise((done) => (openAsk ? openAsk({ title, text, yes, no, danger, done }) : done(window.confirm(`${title}\n\n${text}`))))

export function AskHost() {
  const [q, setQ] = useState(null)
  useEffect(() => { openAsk = setQ; return () => { openAsk = null } }, [])
  useEffect(() => {
    if (!q) return
    const key = (e) => e.key === 'Escape' && close(false)
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  if (!q) return null
  const close = (v) => { setQ(null); q.done(v) }
  return (
    <div className="adm-m adm-ask" role="alertdialog" aria-modal="true" aria-labelledby="ask-t" onMouseDown={(e) => e.target === e.currentTarget && close(false)}>
      <div>
        <h3 id="ask-t">{q.title}</h3>
        {q.text && <p>{q.text}</p>}
        <div className="ask-btns">
          {q.no && <button type="button" className="btn ghost" autoFocus onClick={() => close(false)}>{q.no}</button>}
          <button type="button" className={`btn ${q.danger ? 'ask-dng' : ''}`} autoFocus={!q.no} onClick={() => close(true)}>{q.yes}</button>
        </div>
      </div>
    </div>)
}
