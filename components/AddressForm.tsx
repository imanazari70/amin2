"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const EXAMPLES = [
  "Smedsbacksgatan 32, Gärdet/Östermalm, Stockholms kommun",
  "Hornsgatan 153, 7tr Södermalm - Högalid, Stockholms kommun",
  "Skagafjordsgatan 3, Kista Gård, Stockholms kommun",
];

export function AddressForm({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const v = value.trim();
    if (v.length < 5) return setError("Skriv gatuadress och nummer, eller klistra in en länk från Hemnet.");
    setError("");
    router.push(`/rapport?q=${encodeURIComponent(v)}`);
  }

  return (
    <form className="addr" onSubmit={submit} role="search">
      <label htmlFor="addr">Adress eller Hemnet-länk</label>
      <div className="addr__row">
        <input id="addr" name="q" value={value} onChange={(e) => setValue(e.target.value)}
          placeholder="Hornsgatan 153, Södermalm, Stockholms kommun" autoComplete="street-address"
          aria-invalid={!!error} aria-describedby={error ? "addr-err" : undefined} />
        <button type="submit">Visa gratis rapport</button>
      </div>
      {error && <p id="addr-err" className="err">{error}</p>}
      <p className="addr__ex">Prova:{" "}
        {EXAMPLES.map((ex) => (
          <button type="button" key={ex} className="chip" onClick={() => setValue(ex)}>{ex.split(",")[0]}</button>
        ))}
      </p>
    </form>
  );
}
