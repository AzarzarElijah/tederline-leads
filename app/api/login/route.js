import { NextResponse } from "next/server";
import { COOKIE, sessionToken, safeEqual } from "@/lib/auth";

export async function POST(req) {
  const { password } = await req.json().catch(() => ({}));
  const token = await sessionToken();
  if (!token) return NextResponse.json({ error: "Login is not configured on the server." }, { status: 500 });
  if (!safeEqual(String(password || ""), process.env.APP_PASSWORD)) {
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}
