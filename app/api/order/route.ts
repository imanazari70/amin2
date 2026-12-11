import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !body?.address)
    return NextResponse.json({ error: "Ogiltig e-post eller adress" }, { status: 400 });

  const orderId = "DF-" + Date.now().toString(36).toUpperCase();
  // TODO: spara i databas, skicka bekräftelse och starta betalning (Stripe, Klarna eller Swish).
  console.log("Ny beställning", { orderId, ...body });
  return NextResponse.json({ orderId });
}
