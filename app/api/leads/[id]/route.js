import { NextResponse } from "next/server";
import { updateLeads, clean } from "@/lib/store";

export async function PATCH(req, { params }) {
  const { id } = await params;
  const patch = clean((await req.json().catch(() => ({}))) || {});
  const lead = await updateLeads((leads) => {
    let found = null;
    const next = leads.map((l) => (l.id === id ? (found = { ...l, ...patch, updatedAt: new Date().toISOString() }) : l));
    return { next, result: found };
  });
  if (!lead) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ lead });
}

export async function DELETE(_req, { params }) {
  const { id } = await params;
  await updateLeads((leads) => ({ next: leads.filter((l) => l.id !== id), result: null }));
  return NextResponse.json({ ok: true });
}
