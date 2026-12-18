import { NextResponse } from "next/server";
import { readLeads, updateLeads, clean } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const { leads } = await readLeads();
  return NextResponse.json({ leads });
}

// Accepts one lead or an array (CSV import).
export async function POST(req) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const items = (Array.isArray(body) ? body : [body]).slice(0, 2000);
  const now = new Date().toISOString();
  const created = items
    .map((x) => ({ status: "New", ...clean(x) }))
    .filter((x) => x.name || x.company || x.email)
    .map((x) => ({ id: crypto.randomUUID(), createdAt: now, updatedAt: now, ...x }));
  if (!created.length) return NextResponse.json({ error: "A lead needs a name, company or email." }, { status: 400 });
  await updateLeads((leads) => ({ next: [...created, ...leads], result: null }));
  return NextResponse.json({ leads: created });
}
