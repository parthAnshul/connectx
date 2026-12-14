import { cookies, headers } from "next/headers";

/** The anonymous device id set by middleware (falls back to the header on the very first request). */
export async function getDeviceId(): Promise<string | null> {
  const c = (await cookies()).get("cx_did")?.value;
  if (c) return c;
  return (await headers()).get("x-cx-did");
}
