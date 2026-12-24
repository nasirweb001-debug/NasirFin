import crypto from "crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "nasirfin_session";

function getSecret(): string {
  const secret = process.env.SESSION_SECRET || process.env.APP_PIN || "nasirfin-dev-secret-change-me";
  return secret;
}

export function getConfiguredPin(): string {
  return (process.env.APP_PIN || "7860").trim();
}

export function verifyPin(inputPin: string): boolean {
  const expected = Buffer.from(getConfiguredPin(), "utf8");
  const actual = Buffer.from(inputPin.trim(), "utf8");
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function signSessionToken(): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 30; // 30 days
  const payload = `owner:${exp}`;
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, providedSig] = parts;
  const expectedSig = crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  const [, expStr] = payload.split(":");
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  return true;
}

export async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
