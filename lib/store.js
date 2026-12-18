import { get, put, BlobPreconditionFailedError } from "@vercel/blob";

const PATH = "data/leads.json";
// A store connected with the "LEADS" prefix takes priority over the default BLOB_READ_WRITE_TOKEN.
const token = process.env.LEADS_READ_WRITE_TOKEN || undefined;

export async function readLeads() {
  const res = await get(PATH, { access: "private", useCache: false, token });
  if (!res || res.statusCode !== 200) return { leads: [], etag: null };
  const text = await new Response(res.stream).text();
  return { leads: JSON.parse(text || "[]"), etag: res.blob.etag };
}

// Read-modify-write with an ETag check, retried if someone else saved in between.
export async function updateLeads(fn) {
  for (let i = 0; i < 5; i++) {
    const { leads, etag } = await readLeads();
    const { next, result } = fn(leads);
    try {
      await put(PATH, JSON.stringify(next), {
        access: "private",
        token,
        contentType: "application/json",
        addRandomSuffix: false,
        cacheControlMaxAge: 60,
        ...(etag ? { ifMatch: etag } : { allowOverwrite: false }),
      });
      return result;
    } catch (e) {
      const conflict = e instanceof BlobPreconditionFailedError || /already exists|precondition/i.test(e?.message || "");
      if (!conflict || i === 4) throw e;
    }
  }
}

export const STATUSES = ["New", "Contacted", "Qualified", "Proposal", "Won", "Lost"];
const FIELDS = ["name", "company", "email", "phone", "source", "status", "value", "followUp", "notes"];

export function clean(input) {
  const o = {};
  for (const f of FIELDS) {
    if (input[f] === undefined) continue;
    let v = input[f];
    if (f === "value") v = Number(String(v).replace(/[^0-9.\-]/g, "")) || 0;
    else v = String(v ?? "").slice(0, f === "notes" ? 5000 : 300).trim();
    if (f === "status" && !STATUSES.includes(v)) v = "New";
    if (f === "followUp" && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) v = "";
    o[f] = v;
  }
  return o;
}
