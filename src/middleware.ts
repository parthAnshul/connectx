import { NextResponse, type NextRequest } from "next/server";
import { OPERATOR_COOKIE, verifyOperator } from "@/lib/auth";

export const DEVICE_COOKIE = "cx_did";
const YEAR = 60 * 60 * 24 * 365;

/** Guards the operator area, and gives every student browser an anonymous device id on its first visit. */
export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path.startsWith("/operator") && path !== "/operator/login") {
    const ok = await verifyOperator(req.cookies.get(OPERATOR_COOKIE)?.value, process.env.SESSION_SECRET ?? "");
    if (!ok) return NextResponse.redirect(new URL("/operator/login", req.url));
    return NextResponse.next();
  }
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
