import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordFailedLogin,
  signSessionToken,
  verifyPin,
} from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const fwd = request.headers.get("x-forwarded-for");
    const ipKey = fwd ? fwd.split(",")[0].trim() : "owner";
    const rate = checkLoginRateLimit(ipKey);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many attempts. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const pin = String(body?.pin ?? "");

    if (!/^[0-9]{4}$/.test(pin) || !verifyPin(pin)) {
      recordFailedLogin(ipKey);
      return NextResponse.json({ error: "Invalid PIN" }, { status: 401 });
    }

    clearLoginRateLimit(ipKey);
    const token = signSessionToken();
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
}
