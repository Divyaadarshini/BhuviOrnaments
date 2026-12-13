import { useRef, useState } from 'react'
import { useAdmin } from '../AdminContext'
import { Modal, Field, ask } from '../ui'
import { adminApi } from '../adminApi'
import { resize } from '../ImageManager'
import { inCat } from '../../services/categories'

// Categories shown in the shop and in "Shop by category" on the home page, each with a round image.
// settings.cats = ['Necklaces', …] (order on the site); settings.catImgs = { Necklaces: { img?, x?, y? } }
// img: a chosen photo (otherwise the newest product's photo is used); x/y: which part shows in the circle (0–100).

function Circle({ src, x = 50, y = 50, size = 96 }) {
  return (
    <span className="cat-circle" style={{ width: size, height: size }}>
      {src ? <img src={src} alt="" style={{ objectPosition: `${x}% ${y}%` }} /> : <span className="cat-none">No photo</span>}
    </span>)
}

function Editor({ name: initName, isNew, cfg, products, allCats, onSave, onClose }) {
  const [name, setName] = useState(initName || ''), [img, setImg] = useState(cfg.img || ''), [x, setX] = useState(cfg.x ?? 50), [y, setY] = useState(cfg.y ?? 50)
  const [pick, setPick] = useState(false), [busy, setBusy] = useState(''), [err, setErr] = useState(''), file = useRef()
  const members = products.filter((p) => !isNew && inCat(p, initName)) // products shown in this category
  const auto = (members.find((p) => p.cat === initName && p.img) || members.find((p) => p.img))?.img
  const shown = img || auto
  // photos to choose from: this category's product photos, or every product's when the category is new/empty
  const pool = (members.length ? members : products).flatMap((p) => [p.img, ...(p.imgs || []).map(([s]) => s)]).filter(Boolean)
  const upload = async (f) => {
    setErr(''); setBusy('Uploading…')
    try { setImg(await adminApi.upload(await resize(f), `category-${name || 'new'}`)); setX(50); setY(50) } catch (e) { setErr(e.message) }
    setBusy(''); if (file.current) file.current.value = ''
  }
  const save = () => {
    const n = name.trim()
    if (!n) return setErr('Enter a category name.')
    if (isNew && allCats.some((c) => c.toLowerCase() === n.toLowerCase())) return setErr('That category already exists.')
    if (isNew && !img) return setErr('Add a photo for the new category.')
    onSave(n, { ...(img ? { img } : {}), ...(x !== 50 ? { x } : {}), ...(y !== 50 ? { y } : {}) })
  }
  return (
    <Modal onClose={onClose}>
      <h2>{isNew ? 'Add category' : `Edit ${initName}`}</h2>
      <div className="cat-edit">
        <div className="cat-prev"><Circle src={shown} x={x} y={y} size={150} /><small className="cc">{img ? 'Chosen photo' : auto ? 'Automatic: newest product' : ''}</small></div>
        <div className="cat-fields">
          {isNew ? <Field full label="Category name *"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rings" /></Field>
            : <p className="cc" style={{ margin: 0 }}>{members.length} products in this category</p>}
          <label className="l">Move the photo inside the circle</label>
          <div className="cat-slide"><span>Up ↕ Down</span><input type="range" min="0" max="100" value={y} onChange={(e) => setY(+e.target.value)} disabled={!shown} /></div>
          <div className="cat-slide"><span>Left ↔ Right</span><input type="range" min="0" max="100" value={x} onChange={(e) => setX(+e.target.value)} disabled={!shown} /></div>
        </div>
      </div>
      <div className="bar2" style={{ flexWrap: 'wrap' }}>
        <label className="btn" style={{ cursor: busy ? 'wait' : 'pointer' }}>{busy || 'Upload photo'}
          <input ref={file} type="file" accept="image/*" hidden disabled={!!busy} onChange={(e) => e.target.files[0] && upload(e.target.files[0])} /></label>
        <button type="button" className="btn ghost" onClick={() => setPick(!pick)}>{pick ? 'Hide product photos' : 'Choose from product photos'}</button>
        {!isNew && img && <button type="button" className="btn ghost" onClick={() => { setImg(''); setX(50); setY(50) }}>Use automatic photo</button>}
      </div>
      {pick && <div className="cat-pool">{pool.slice(0, 120).map((s) => <button type="button" key={s} className={s === img ? 'on' : ''} onClick={() => { setImg(s); setX(50); setY(50); setPick(false) }}><img src={s} alt="" loading="lazy" /></button>)}</div>}
      <p className="er">{err}</p>
      <div className="bar2"><button className="btn" onClick={save}>Save</button><button className="btn ghost" onClick={onClose}>Cancel</button></div>
    </Modal>)
}

export default function Categories() {
  const { data, update } = useAdmin(), S = data.settings, cats = S.cats || [], imgs = S.catImgs || {}, P = data.products
  const [edit, setEdit] = useState(null)
  const count = (c) => P.filter((p) => inCat(p, c)).length
  const autoImg = (c) => (P.find((p) => p.cat === c && p.img) || P.find((p) => inCat(p, c) && p.img))?.img
  const save = (name, cfg) => {
    update((d) => {
      const catImgs = { ...(d.settings.catImgs || {}) }
      if (Object.keys(cfg).length) catImgs[name] = cfg; else delete catImgs[name]
      const list = d.settings.cats.includes(name) ? d.settings.cats : [...d.settings.cats, name]
      return { ...d, settings: { ...d.settings, cats: list, catImgs } }
    })
    setEdit(null)
  }
  const move = (i, to) => update((d) => { const l = [...d.settings.cats]; const [c] = l.splice(i, 1); l.splice(to, 0, c); return { ...d, settings: { ...d.settings, cats: l } } })
  const remove = async (c) => {
    const main = P.filter((p) => p.cat === c).length
    if (main) return ask({ title: `${c} can't be deleted yet`, text: `It is the main category of ${main} product${main === 1 ? '' : 's'}. Move them to another category first (Products → Edit).`, yes: 'OK', no: null, danger: false })
    const extra = count(c)
    if (!(await ask({ title: `Delete the “${c}” category?`, text: `It disappears from the shop and the home page straight away.${extra ? ` ${extra} product${extra === 1 ? ' is' : 's are'} also shown in it; they stay in their main category.` : ''}`, yes: 'Delete category' }))) return
    update((d) => {
      const catImgs = { ...(d.settings.catImgs || {}) }; delete catImgs[c]
      const products = d.products.map((p) => (p.also?.includes(c) ? { ...p, also: p.also.filter((x) => x !== c) } : p))
      return { ...d, products, settings: { ...d.settings, cats: d.settings.cats.filter((x) => x !== c), catImgs } }
    })
  }
  return (<>
    <div className="bar2" style={{ justifyContent: 'space-between' }}><h2>Categories</h2><button className="btn" onClick={() => setEdit({ isNew: true })}>Add category</button></div>
    <p className="cc">These appear in the shop and as round images under “Shop by category” on the home page, in this order. Pick a photo for each, or leave it automatic (the newest product's photo).</p>
    <div className="cat-list">
      {cats.map((c, i) => (
        <div key={c} className="cat-row">
          <Circle src={imgs[c]?.img || autoImg(c)} x={imgs[c]?.x} y={imgs[c]?.y} size={72} />
          <div className="cat-info"><b>{c}</b><small className="cc">{count(c)} products · {imgs[c]?.img ? 'chosen photo' : 'automatic photo'}</small></div>
          <div className="cat-acts">
            <button className="btn ghost" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move ${c} up`}>↑</button>
            <button className="btn ghost" disabled={i === cats.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move ${c} down`}>↓</button>
            <button className="btn ghost" onClick={() => setEdit({ name: c })}>Edit</button>
            <button className="btn dng" onClick={() => remove(c)}>Delete</button>
          </div>
        </div>))}
    </div>
    {edit && <Editor name={edit.name} isNew={!!edit.isNew} cfg={edit.name ? imgs[edit.name] || {} : {}} products={P} allCats={cats} onSave={save} onClose={() => setEdit(null)} />}
  </>)
}
