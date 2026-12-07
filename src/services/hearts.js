// A short shower of pink hearts falling from the top of the page (about 2.5 s), shown when a
// piece is added to the wishlist. Skipped for people who prefer reduced motion.
const COLORS = ['#E8457A', '#F06292', '#D81B60', '#FF8FB1', '#C2185B']

export function heartRain() {
  if (typeof document === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  document.querySelector('.heart-rain')?.remove()
  const box = document.createElement('div')
  box.className = 'heart-rain'
  box.setAttribute('aria-hidden', 'true')
  // Enough hearts to fill the screen: about one per 4,500 px² (≈65 on a phone, ≈200 on a laptop),
  // spread evenly across the width and released in waves so the whole screen is covered top to bottom.
  const count = Math.min(220, Math.max(60, Math.round((innerWidth * innerHeight) / 4500)))
  for (let i = 0; i < count; i++) {
    const h = document.createElement('span')
    h.textContent = '♥'
    const size = 14 + Math.random() * 26
    const left = ((i + Math.random()) / count) * 100 // evenly spread, slightly jittered
    h.style.cssText = `left:${left}%;font-size:${size}px;color:${COLORS[i % COLORS.length]};` +
      `animation-delay:${Math.random() * 1.1}s;animation-duration:${1.4 + Math.random() * 0.9}s;--drift:${(Math.random() - 0.5) * 90}px;--spin:${(Math.random() - 0.5) * 80}deg`
    box.appendChild(h)
  }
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
