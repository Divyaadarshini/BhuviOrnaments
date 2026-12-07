import { useNavigate } from 'react-router-dom'

// Round "‹" back button. Goes back to the previous page on this site; if the visitor arrived
// directly (e.g. from an Instagram or WhatsApp link) it goes to `fallback`.
// `bar` wraps it in its own row (used on the product page); otherwise it sits inline, e.g. before a title.
export default function BackButton({ fallback = '/', bar = false }) {
  const nav = useNavigate()
  const back = () => (window.history.state?.idx > 0 ? nav(-1) : nav(fallback))
  const btn = (
    <button type="button" className="back" onClick={back} aria-label="Back" title="Back">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
    </button>)
  return bar ? <div className="wrap backbar">{btn}</div> : btn
}
