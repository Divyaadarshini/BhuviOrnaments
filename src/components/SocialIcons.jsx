import { useId } from 'react'
// Small WhatsApp (solid) and Instagram (outline) logos shown next to every WhatsApp / Instagram link on the site.
// WhatsApp: solid chat bubble in the text colour, with the phone cut out so the background shows through
// (white bubble on the green buttons, dark bubble on light backgrounds).
export const WaIcon = ({ size = 18 }) => {
  const id = `wa-${useId().replace(/:/g, '')}` // own mask per logo (a shared one breaks when the first copy is hidden)
  return (
  <svg className="soc-ic" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <defs><mask id={id}>
      <path fill="#fff" d="M12 2.2A9.8 9.8 0 0 0 3.6 17l-1.3 4.8 4.9-1.3A9.8 9.8 0 1 0 12 2.2Z" />
      <path fill="#000" d="M17.3 14.6c-.3-.1-1.7-.8-1.9-.9-.3-.1-.5-.1-.7.1l-.9 1.1c-.2.2-.3.2-.6.1a7.8 7.8 0 0 1-3.9-3.4c-.3-.5.3-.5.8-1.6.1-.2 0-.4 0-.5l-.9-2.1c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3 1.8.8 2.5.8 3.4.7.6-.1 1.7-.7 1.9-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.6-.3Z" />
    </mask></defs>
    <rect width="24" height="24" fill="currentColor" mask={`url(#${id})`} />
  </svg>)
}

// Instagram: outline style in the text colour of wherever it sits.
export const IgIcon = ({ size = 18 }) => (
  <svg className="soc-ic" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="5.2" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.3" cy="6.7" r="1.1" fill="currentColor" stroke="none" />
  </svg>)
