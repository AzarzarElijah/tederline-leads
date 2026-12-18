import { get, head, put, BlobPreconditionFailedError, BlobNotFoundError } from "@vercel/blob";

const PATH = "data/leads.json";
// A store connected with the "LEADS" prefix takes priority over the default BLOB_READ_WRITE_TOKEN.
const token = process.env.LEADS_READ_WRITE_TOKEN || undefined;

export async function readLeads() {
  // The ETag that put({ ifMatch }) checks against comes from head(); get() returns the
  // HTTP header form, which never matches. Take the ETag first, then the content, so a
  // write that lands in between makes the conditional put fail and retry.
  let etag = null;
  try {
    etag = (await head(PATH, { token })).etag;
  } catch (e) {
    if (e instanceof BlobNotFoundError) return { leads: [], etag: null };
    throw e;
  }
  const res = await get(PATH, { access: "private", useCache: false, token });
  if (!res || res.statusCode !== 200) return { leads: [], etag: null };
  const text = await new Response(res.stream).text();
  const data = JSON.parse(text || "[]");
  return { leads: Array.isArray(data) ? data : [], etag };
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
        // Last try writes unconditionally so a misbehaving ETag check can never block saving.
        ...(i === 4 ? { allowOverwrite: true } : etag ? { ifMatch: etag } : { allowOverwrite: false }),
      });
      return result;
    } catch (e) {
      const conflict = e instanceof BlobPreconditionFailedError || /already exists|precondition/i.test(e?.message || "");
      if (!conflict || i === 4) throw e;
    }
  }
}

export const STATUSES = ["New", "Contacted", "Qualified", "Proposal", "Won", "Lost"];
export const KINDS = ["קולי", "קוף", "וו", "למד", "יוד", "AI"];
const FIELDS = ["name", "company", "email", "phone", "source", "status", "kind", "website", "value", "followUp", "notes"];

export function clean(input) {
  const o = {};
  for (const f of FIELDS) {
    if (input[f] === undefined) continue;
    let v = input[f];
    if (f === "value") v = Number(String(v).replace(/[^0-9.\-]/g, "")) || 0;
    else v = String(v ?? "").slice(0, f === "notes" ? 5000 : 300).trim();
    if (f === "status" && !STATUSES.includes(v)) v = "New";
    if (f === "kind" && !KINDS.includes(v)) v = "";
    if (f === "website" && v && !/^https?:\/\//i.test(v)) v = "https://" + v;
    if (f === "followUp" && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) v = "";
    o[f] = v;
  }
  return o;
}
