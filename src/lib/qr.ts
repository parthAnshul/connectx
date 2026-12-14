/** Address inside printed QR codes: PUBLIC_BASE_URL, else the address the operator is using. */
export function qrBaseUrl(env: string | undefined, host: string | null, proto: string | null): string {
  if (env) return env.replace(/\/$/, "");
  if (host) return `${proto || "https"}://${host}`;
  return "http://localhost:3000";
}
