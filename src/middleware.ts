import { NextResponse, type NextRequest } from "next/server";

export const DEVICE_COOKIE = "cx_did";
const YEAR = 60 * 60 * 24 * 365;

/** Gives every browser an anonymous device id on its first page visit. */
export function middleware(req: NextRequest) {
  if (req.cookies.get(DEVICE_COOKIE)) return NextResponse.next();
  const id = crypto.randomUUID();
  const headers = new Headers(req.headers);
  headers.set("x-cx-did", id);
  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(DEVICE_COOKIE, id, { httpOnly: true, sameSite: "lax", maxAge: YEAR, path: "/", secure: process.env.NODE_ENV === "production" });
  return res;
}

export const config = {
  matcher: ["/((?!_next/|api/|favicon.ico|.*\\.(?:png|svg|ico|txt)$).*)"],
};
