// A short shower of pink hearts falling from the top of the page (about 2.5 s), shown when a
// piece is added to the wishlist. Skipped for people who prefer reduced motion.
const COLORS = ['#E8457A', '#F06292', '#D81B60', '#FF8FB1', '#C2185B']
// One ready-made heart picture per colour. Pictures (instead of the ♥ text character with a shadow)
// are drawn once and then only moved by the graphics card, so the shower stays smooth.
const HEART = COLORS.map((c) => `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path fill='${c}' d='M12 21.2s-7.6-4.6-9.7-9.4C.8 8.2 3 4.4 6.7 4.4c2.1 0 3.6 1.2 5.3 3.2 1.7-2 3.2-3.2 5.3-3.2 3.7 0 5.9 3.8 4.4 7.4-2.1 4.8-9.7 9.4-9.7 9.4z'/></svg>`)}")`)

export function heartRain() {
  if (typeof document === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  document.querySelector('.heart-rain')?.remove()
  const box = document.createElement('div')
  box.className = 'heart-rain'
  box.setAttribute('aria-hidden', 'true')
  // About 36 hearts on a phone up to 90 on a big screen, spread evenly across the width and released
  // in waves over the first second so the whole screen is covered top to bottom.
  const count = Math.min(90, Math.max(36, Math.round((innerWidth * innerHeight) / 11000)))
  const frag = document.createDocumentFragment()
  for (let i = 0; i < count; i++) {
    const h = document.createElement('i')
    const left = ((i + Math.random()) / count) * 100 // evenly spread, slightly jittered
    h.style.cssText = `left:${left}%;background-image:${HEART[i % HEART.length]};--s:${(0.55 + Math.random() * 0.9).toFixed(2)};` +
      `animation-delay:${(Math.random() * 1.1).toFixed(2)}s;animation-duration:${(1.4 + Math.random() * 0.9).toFixed(2)}s;` +
      `--drift:${Math.round((Math.random() - 0.5) * 90)}px;--spin:${Math.round((Math.random() - 0.5) * 80)}deg`
    frag.appendChild(h)
  }
  box.appendChild(frag)
  document.body.appendChild(box)
  setTimeout(() => box.remove(), 3000)
}

// Party-popper burst: confetti shoots up from a point (e.g. the cart's "Free shipping" badge) and falls.
// bright, saturated colours so the confetti pops against the cream cart
const CONFETTI = ['#FF1F6B', '#FF8A00', '#FFD400', '#00D26A', '#00B8FF', '#7B5CFF', '#FF3EC8', '#FF5A36']
export function popper(x = innerWidth / 2, y = innerHeight / 3, count = 70) {
  if (typeof document === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const box = document.createElement('div')
  box.className = 'confetti'
  box.setAttribute('aria-hidden', 'true')
  for (let i = 0; i < count; i++) {
    const s = document.createElement('i')
    const w = 6 + Math.random() * 6, round = Math.random() < 0.3
    s.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${round ? w : w * 0.45}px;background:${CONFETTI[i % CONFETTI.length]};border-radius:${round ? '50%' : '2px'}`
    box.appendChild(s)
    const angle = (-90 + (Math.random() - 0.5) * 150) * (Math.PI / 180), speed = 140 + Math.random() * 220
    const dx = Math.cos(angle) * speed, dy = Math.sin(angle) * speed, spin = (Math.random() - 0.5) * 900
    s.animate([
      { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.35 },
      { transform: `translate(calc(-50% + ${dx * 1.35}px), calc(-50% + ${dy + 420}px)) rotate(${spin}deg)`, opacity: 0 },
    ], { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.15,.7,.35,1)', fill: 'forwards' })
  }
  document.body.appendChild(box)
  setTimeout(() => box.remove(), 2400)
}

// Confetti over a whole area (e.g. the open cart): poppers fire from both bottom corners and the
// middle, while more confetti rains down across the full width. About 4 s.
export function celebrate(rect) {
  if (typeof document === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const { left, top, width, height } = rect
  const box = document.createElement('div')
  box.className = 'confetti'
  box.setAttribute('aria-hidden', 'true')
  box.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;right:auto;bottom:auto`
  const piece = (x, y) => {
    const s = document.createElement('i'), w = 6 + Math.random() * 7, round = Math.random() < 0.3
    s.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${round ? w : w * 0.45}px;background:${CONFETTI[Math.floor(Math.random() * CONFETTI.length)]};border-radius:${round ? '50%' : '2px'}`
    box.appendChild(s)
    return s
  }
  // poppers: bottom-left, bottom-right and centre, shooting up and inwards
  for (const [ox, oy, aim] of [[0.08, 0.92, -60], [0.92, 0.92, -120], [0.5, 0.55, -90]]) {
    for (let i = 0; i < 45; i++) {
      const s = piece(width * ox, height * oy)
      const a = (aim + (Math.random() - 0.5) * 70) * Math.PI / 180, v = height * (0.35 + Math.random() * 0.45)
      const dx = Math.cos(a) * v, dy = Math.sin(a) * v, spin = (Math.random() - 0.5) * 1000
      s.animate([
        { transform: 'translate(-50%,-50%) rotate(0)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.4 },
        { transform: `translate(calc(-50% + ${dx * 1.25}px), calc(-50% + ${dy + height * 0.6}px)) rotate(${spin}deg)`, opacity: 0 },
      ], { duration: 2800 + Math.random() * 900, easing: 'cubic-bezier(.12,.75,.35,1)', fill: 'forwards' })
    }
  }
  // rain across the whole width
  for (let i = 0; i < Math.round(width / 3.5); i++) {
    const s = piece(Math.random() * width, -16), sway = (Math.random() - 0.5) * 120, spin = (Math.random() - 0.5) * 900
    s.animate([
      { transform: 'translate(-50%,0) rotate(0)', opacity: 1 },
      { transform: `translate(calc(-50% + ${sway}px), ${height + 30}px) rotate(${spin}deg)`, opacity: 0.9 },
    ], { duration: 2200 + Math.random() * 900, delay: Math.random() * 900, easing: 'cubic-bezier(.3,.1,.6,1)', fill: 'both' })
  }
  document.body.appendChild(box)
  setTimeout(() => box.remove(), 4200)
}

// Two party poppers in the sale banner: confetti shoots inwards from both ends, crosses the banner
// and flutters down just below it. About 3 s.
export function bannerPoppers(el) {
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const r = el.getBoundingClientRect(), wide = r.width > 560, n = wide ? 60 : 34
  if (r.bottom < 0) return // already scrolled past the banner
  const box = document.createElement('div')
  box.className = 'confetti'
  box.setAttribute('aria-hidden', 'true')
  for (const side of [0, 1]) for (let i = 0; i < n; i++) {
    const s = document.createElement('i'), w = 5 + Math.random() * 5, round = Math.random() < 0.3, dir = side ? -1 : 1
    const popperEl = el.querySelectorAll('.ss-pop')[side].getBoundingClientRect()
    s.style.cssText = `left:${popperEl.left + popperEl.width / 2}px;top:${popperEl.top + popperEl.height / 3}px;width:${w}px;height:${round ? w : w * 0.45}px;background:${CONFETTI[i % CONFETTI.length]};border-radius:${round ? '50%' : '2px'}`
    box.appendChild(s)
    const dx = dir * r.width * (0.04 + Math.random() * 0.46), dy = r.height * (Math.random() * 0.9 - 0.6), spin = (Math.random() - 0.5) * 900
    s.animate([
      { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1, easing: 'cubic-bezier(.1,.8,.3,1)' },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.3, easing: 'ease-in' },
      { transform: `translate(calc(-50% + ${dx * 1.06}px), calc(-50% + ${dy + r.height * 0.75}px)) rotate(${spin * 0.8}deg)`, opacity: 1, offset: 0.75, easing: 'linear' },
      { transform: `translate(calc(-50% + ${dx * 1.1}px), calc(-50% + ${dy + r.height * 1.4}px)) rotate(${spin}deg)`, opacity: 0 },
    ], { duration: 2200 + Math.random() * 800, fill: 'forwards' })
  }
  document.body.appendChild(box)
  setTimeout(() => box.remove(), 3200)
}
