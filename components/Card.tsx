import type { ReactNode } from "react";

export function Card({ title, note, tone = "neutral", children, wide }: {
  title: string; note?: string; tone?: "neutral" | "ok" | "warn" | "danger"; children: ReactNode; wide?: boolean;
}) {
  return (
    <section className={`card card--${tone}${wide ? " card--wide" : ""}`} aria-labelledby={slug(title)}>
      <header className="card__head">
        <h2 id={slug(title)}>{title}</h2>
        {note && <span className="card__note">{note}</span>}
      </header>
      {children}
    </section>
  );
}

export function CardSkeleton({ title, wide }: { title: string; wide?: boolean }) {
  return (
    <section className={`card card--loading${wide ? " card--wide" : ""}`} aria-busy="true" aria-label={`${title} laddas`}>
      <header className="card__head"><h2>{title}</h2></header>
      <div className="sk sk--line" style={{ width: "70%" }} />
      <div className="sk sk--line" style={{ width: "90%" }} />
      <div className="sk sk--line" style={{ width: "55%" }} />
    </section>
  );
}

export function CardError({ title }: { title: string }) {
  return (
    <Card title={title} tone="warn">
      <p className="muted">Datakällan svarade inte. Ladda om sidan om en stund för att försöka igen.</p>
    </Card>
  );
}

const slug = (title: string) => "c-" + title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-");
