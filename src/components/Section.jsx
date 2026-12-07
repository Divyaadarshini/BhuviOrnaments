// `lead` is shown just before the title (e.g. a back button).
export default function Section({ title, aside, children, id, lead }) {
  return <section id={id}><div className="wrap"><div className="head"><h2 className={lead ? 'with-lead' : undefined}>{lead}{title}</h2>{aside && <span className="cc">{aside}</span>}</div>{children}</div></section>
}
