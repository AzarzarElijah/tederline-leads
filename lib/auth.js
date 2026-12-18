export const COOKIE = "tl_session";

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Buffer.from(sig).toString("hex");
}

// The session token is derived from the password, so changing APP_PASSWORD signs everyone out.
export async function sessionToken() {
  const secret = process.env.SESSION_SECRET;
  const pw = process.env.APP_PASSWORD;
  if (!secret || !pw) return null;
  return hmac(secret, "tl-session:" + pw);
}

export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function isAuthed(req) {
  const t = await sessionToken();
  const c = req.cookies.get(COOKIE)?.value;
  return !!t && safeEqual(c || "", t);
}
