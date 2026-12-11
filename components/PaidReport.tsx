"use client";
import { useState, type FormEvent } from "react";

export const CHECKS = [
  { id: "fukt", name: "Fukt och vattenskador", why: "Badrum, källare och kök utan dokumenterat tätskikt." },
  { id: "stammar", name: "Stambyte", why: "Rör äldre än ~50 år kan ge en stor avgiftshöjning." },
  { id: "brf", name: "Föreningens ekonomi", why: "Lån per m², underhållsplan och planerade avgiftshöjningar." },
  { id: "el", name: "Elsystem", why: "Gammal el utan jordade uttag eller jordfelsbrytare." },
  { id: "asbest", name: "Asbest och PCB", why: "Vanligt i hus byggda 1956–1980." },
  { id: "radon", name: "Radon och blåbetong", why: "Senaste mätning och byggmaterial." },
  { id: "tak", name: "Tak, fasad och dränering", why: "Livslängd och planerade renoveringar." },
  { id: "ventilation", name: "Ventilation", why: "Senaste OVK-besiktning och anmärkningar." },
] as const;

type Status = "idle" | "sending" | "done" | "error";

export function PaidReport({ address }: { address: string }) {
  const [status, setStatus] = useState<Status>("idle");
  const [orderId, setOrderId] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setStatus("sending");
    try {
      const r = await fetch("/api/order", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, email: fd.get("email"), phone: fd.get("phone"), hemnet: fd.get("hemnet"), checks: fd.getAll("checks") }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      setOrderId(data.orderId); setStatus("done");
    } catch { setStatus("error"); }
  }

  if (status === "done")
    return (
      <section className="paid" id="bestall" aria-live="polite">
        <h2>Beställning mottagen</h2>
        <p>Ordernummer <strong>{orderId}</strong>. Du får rapporten för {address} via e-post inom 48 timmar.</p>
      </section>
    );

  return (
    <section className="paid" id="bestall" aria-labelledby="paid-h">
      <div className="paid__intro">
        <h2 id="paid-h">Det du inte ser på visningen</h2>
        <p>Vi går igenom årsredovisning, stadgar, energideklaration och byggår och visar vad som kan bli dyrt efter köpet.</p>
        <p className="price"><strong>495 kr</strong> <span>en rapport, levereras inom 48 timmar</span></p>
      </div>
      <form onSubmit={submit} className="paid__form">
        <fieldset>
          <legend>Det här granskar vi</legend>
          {CHECKS.map((c) => (
            <label key={c.id} className="check">
              <input type="checkbox" name="checks" value={c.id} defaultChecked />
              <span><strong>{c.name}</strong><small>{c.why}</small></span>
            </label>
          ))}
        </fieldset>
        <label>E-post<input type="email" name="email" required autoComplete="email" /></label>
        <label>Telefon (valfritt)<input type="tel" name="phone" autoComplete="tel" /></label>
        <label>Länk till annonsen (valfritt)<input type="url" name="hemnet" placeholder="https://www.hemnet.se/bostad/…" /></label>
        <button type="submit" disabled={status === "sending"}>
          {status === "sending" ? "Skickar beställning…" : "Beställ rapport för 495 kr"}
        </button>
        {status === "error" && <p className="err">Beställningen gick inte igenom. Kontrollera e-postadressen och försök igen.</p>}
      </form>
    </section>
  );
}
