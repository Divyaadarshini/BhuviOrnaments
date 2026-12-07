import { fmt } from './catalog'

// Cart totals. Shipping is not charged on the site: it depends on the delivery location and is
// confirmed with the customer on WhatsApp, so the total is shown as "₹X + shipping" — except at or
// above settings.free (e.g. 599), where shipping is free, matching the banner.
export function calcTotals(lines, code, coupons, settings = {}) {
  const sub = lines.reduce((s, l) => s + l.product.price * l.q, 0)
  let discount = 0, note = ''
  const c = coupons[code]
  if (c) { if (sub < (c.min || 0)) note = `Add ${fmt(c.min - sub)} more to use ${code}`; else discount = c.t === 'p' ? Math.min((sub * c.v) / 100, c.max || Infinity) : c.v }
  const total = Math.max(sub - discount, 0)
  return { sub, discount, total, note, freeShip: settings.free > 0 && total >= settings.free }
}
