import { useState } from "react";
import { useAdmin } from "../AdminContext";
import { Field } from "../ui";
// Shipping charges are not set here: below the free-shipping amount they depend on the location and are confirmed on WhatsApp.
export default function Settings() {
  const { data, update } = useAdmin(),
    S = data.settings,
    [f, setF] = useState({ wa: S.wa, free: S.free || 0, announce: (S.announce || []).join("\n") }),
    [done, setDone] = useState(false);
  const s = (k) => ({ value: f[k], onChange: (e) => { setF({ ...f, [k]: e.target.value }); setDone(false); } });
  const save = () => {
    update((d) => ({
      ...d,
      settings: {
        ...d.settings,
        wa: f.wa.replace(/\D/g, ""),
        free: +f.free || 0,
        announce: f.announce.split("\n").map((x) => x.trim()).filter(Boolean),
      },
    }));
    setDone(true);
  };
  return (
    <>
      <h2>Store settings</h2>
      <div className="fm" style={{ marginTop: 12 }}>
        <Field label="WhatsApp number (with 91)"><input {...s("wa")} /></Field>
        <Field full label="Scrolling banner messages (one per line)"><textarea rows="3" {...s("announce")} /></Field>
        <Field label="Free shipping on orders above (₹, 0 = off)"><input type="number" min="0" {...s("free")} /></Field>
      </div>
      <p className="cc">Below that amount the cart shows the total as “₹… + shipping”, and you confirm the shipping charge on WhatsApp.</p>
      <div className="bar2">
        <button className="btn" onClick={save}>Save settings</button>
        {done && <span className="ok">Saved</span>}
      </div>
    </>
  );
}
