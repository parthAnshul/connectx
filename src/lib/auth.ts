// Web Crypto only, so this runs in middleware (edge) and in Node.
export const OPERATOR_COOKIE = "cx_op";
export const SESSION_HOURS = 12;

const enc = new TextEncoder();

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Token = "<expiry ms>.<hmac('operator:<expiry>')>". */
export async function signOperator(secret: string, now: Date = new Date()): Promise<string> {
  const exp = now.getTime() + SESSION_HOURS * 3600_000;
  return `${exp}.${await hmac(secret, `operator:${exp}`)}`;
}

export async function verifyOperator(token: string | undefined, secret: string, now: Date = new Date()): Promise<boolean> {
  if (!token || !secret) return false;
  const [exp, mac] = token.split(".");
  if (!exp || !mac || !/^\d+$/.test(exp) || Number(exp) < now.getTime()) return false;
  return safeEqual(mac, await hmac(secret, `operator:${exp}`));
}

export function checkPassword(given: string, expected: string | undefined): boolean {
  if (!expected || !given) return false;
  return safeEqual(given, expected);
}
