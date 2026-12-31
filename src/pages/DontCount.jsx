import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { isOwner, markOwner, unmarkOwner } from '../services/track'

// The team's "don't count me" link (copied from the admin's Analytics page). Opening it leaves this browser
// out of the shop's analytics. It needs no password, gives no admin access and sends nothing to the server.
export default function DontCount() {
  const [left, setLeft] = useState(null) // null until done, then: is this browser left out?
  useEffect(() => { document.title = 'Bhuvi Ornaments team'; markOwner(); setLeft(isOwner()) }, [])
  if (left === null) return null
  return (
    <main className="wrap empty" style={{ padding: '22vh 20px', maxWidth: 520 }}>
      <meta name="robots" content="noindex" />
      {left ? <>
        <h2>This browser won’t be counted</h2>
        <p>Your visits to the shop from this browser are now left out of the visitor numbers. Open this link once in each browser and phone you use.</p>
        <p><Link className="btn" to="/">Go to the shop</Link></p>
        <p style={{ fontSize: 14 }}>Not part of the Bhuvi team? <button type="button" onClick={() => { unmarkOwner(); setLeft(isOwner()) }} style={{ background: 'none', border: 0, padding: 0, font: 'inherit', color: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}>Count this browser as normal</button></p>
      </> : <>
        <h2>This browser is counted as normal</h2>
        <p>To leave it out, open the link again. If you just did, this browser isn’t letting the site remember it: try a normal window instead of a private one.</p>
        <p><Link className="btn" to="/">Go to the shop</Link></p>
      </>}
    </main>)
}
