import { fmt } from './catalog'
export const waLink = (num, text) => `https://wa.me/${num}?text=${encodeURIComponent(text)}`
export function buildOrder(lines, t, code, c) {
  let m = 'Hi, I would like to place an order:\n\n'
  lines.forEach((l, i) => { m += `${i + 1}. ${l.product.name}${l.v ? ` (${l.v})` : ''}\n   Qty: ${l.q}\n   Price: ${fmt(l.product.price)}${l.q > 1 ? ' each' : ''}\n\n` })
  if (t.discount) m += `Subtotal: ${fmt(t.sub)}\nDiscount (${code}): −${fmt(t.discount)}\n`
  m += t.freeShip ? `Total: ${fmt(t.total)} (free shipping)\n\n` : `Total: ${fmt(t.total)} + shipping\n\n`
  m += `Name: ${c.n}\nPhone: ${c.ph}\nAddress: ${[c.a, c.ci, c.st, c.pin].filter(Boolean).join(', ')}\n\nPlease let me know ${t.freeShip ? '' : 'the shipping charge and '}the next steps for payment and delivery.`
  return m
}
