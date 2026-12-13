import { useRef, useState } from 'react'
import { adminApi } from './adminApi'
import { ask } from './ui'

// Product photos: the first one is the cover (shown on cards and first on the product page).
// `pics` is a list of { src, label }. New photos are resized in the browser and saved into
// the photo store through /api/upload (Vercel Blob when hosted, public/images/products/ locally).
const MAX_SIDE = 1200

export async function resize(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(`${file.name} is not an image`)); i.src = url })
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82))
  } finally { URL.revokeObjectURL(url) }
}

export default function ImageManager({ pics, setPics, name }) {
  const [busy, setBusy] = useState(''), [err, setErr] = useState(''), [path, setPath] = useState(''), file = useRef()
  const move = (i, to) => setPics((p) => { const n = [...p]; const [x] = n.splice(i, 1); n.splice(to, 0, x); return n })
  const remove = async (i) => (await ask({ title: i === 0 ? 'Delete the cover photo?' : `Delete photo ${i + 1}?`, text: i === 0 && pics.length > 1 ? 'The next photo becomes the cover. The change goes live when you press Save on the product.' : 'The change goes live when you press Save on the product.', yes: 'Delete photo' })) && setPics((p) => p.filter((_, j) => j !== i))
  const label = (i, v) => setPics((p) => p.map((x, j) => (j === i ? { ...x, label: v } : x)))
  const upload = async (files) => {
    setErr('')
    for (const [n, f] of [...files].entries()) {
      setBusy(`Uploading ${n + 1} of ${files.length}…`)
      try {
        const body = await resize(f)
        const src = await adminApi.upload(body, name)
        setPics((p) => [...p, { src, label: '' }])
      } catch (e) { setErr(e.message); break }
    }
    setBusy(''); if (file.current) file.current.value = ''
  }
  const addPath = () => {
    const v = path.trim()
    if (!/^(\/images\/|https:\/\/).+\.(jpe?g|png|webp)$/i.test(v)) return setErr('Use a path like /images/products/photo.jpg or a full https:// link to a photo')
    setPics((p) => [...p, { src: v, label: '' }]); setPath(''); setErr('')
  }
  return (
    <div className="imgs">
      <label className="l">Photos ({pics.length}) — the first photo is the cover. New photos are stored right away; the product changes go live when you press Save.</label>
      {!pics.length && <p className="cc">No photos yet. Add one below.</p>}
      <div className="imgs-grid">
        {pics.map((p, i) => (
          <div key={p.src + i} className={`imgs-item ${i === 0 ? 'cover' : ''}`}>
            <div className="imgs-ph"><img src={p.src} alt="" />{i === 0 && <span className="imgs-badge">Cover</span>}</div>
            <input placeholder={i === 0 ? 'Label (optional)' : 'Label, e.g. Earrings'} value={p.label} onChange={(e) => label(i, e.target.value)} aria-label={`Label for photo ${i + 1}`} />
            <div className="imgs-acts">
              {i > 0 && <button type="button" className="btn ghost" onClick={() => move(i, 0)}>Make cover</button>}
              <button type="button" className="btn ghost" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label="Move left">←</button>
              <button type="button" className="btn ghost" disabled={i === pics.length - 1} onClick={() => move(i, i + 1)} aria-label="Move right">→</button>
              <button type="button" className="btn dng" onClick={() => remove(i)}>Delete</button>
            </div>
          </div>))}
      </div>
      <div className="bar2" style={{ flexWrap: 'wrap' }}>
        <label className="btn" style={{ cursor: busy ? 'wait' : 'pointer' }}>
          {busy || 'Add photos'}
          <input ref={file} type="file" accept="image/*" multiple hidden disabled={!!busy} onChange={(e) => e.target.files.length && upload(e.target.files)} />
        </label>
        <input style={{ flex: '1 1 200px' }} placeholder="…or a photo link / path" value={path} onChange={(e) => setPath(e.target.value)} />
        <button type="button" className="btn ghost" onClick={addPath}>Add path</button>
      </div>
      {err && <p className="er">{err}</p>}
    </div>)
}
