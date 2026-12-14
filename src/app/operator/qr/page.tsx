import QRCode from "qrcode";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { rooms } from "@/db/schema";
import { headers } from "next/headers";
import { qrBaseUrl } from "@/lib/qr";

export const dynamic = "force-dynamic";

export default async function QrSheet({ searchParams }: { searchParams: Promise<{ room?: string }> }) {
  const { room } = await searchParams;
  const h = await headers();
  const base = qrBaseUrl(process.env.PUBLIC_BASE_URL, h.get("x-forwarded-host") ?? h.get("host"), h.get("x-forwarded-proto"));
  const where = room && /^[0-9a-f-]{36}$/i.test(room) ? and(eq(rooms.active, true), eq(rooms.id, room)) : eq(rooms.active, true);
  const list = await getDb().select().from(rooms).where(where).orderBy(asc(rooms.floor), asc(rooms.name));
  const cards = await Promise.all(
    list.map(async (r) => ({ r, img: await QRCode.toDataURL(`${base}/r/${r.id}?c=${r.checkinCode}`, { width: 480, margin: 1 }) })),
  );
  return (
    <>
      <style>{`@media print { .foot, .noprint { display: none } .qr { page-break-after: always; border: 0 } }
        .qr { text-align: center; border: 1px dashed var(--line); border-radius: 12px; padding: 24px; margin-bottom: 16px; background: #fff }
        .qr img { width: 70%; max-width: 360px }`}</style>
      <p className="noprint hint">QR codes point to {base}. Print this page and stick each card on its room&apos;s door. Making a new QR code for a room stops its old card from working.</p>
      {cards.map(({ r, img }) => (
        <div key={r.id} className="qr">
          <h1 style={{ fontSize: 32 }}>{r.name}</h1>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img} alt={`QR code for ${r.name}`} />
          <p style={{ fontSize: 20 }}>Scan to see this room and check in</p>
          <p className="hint">ConnectX</p>
        </div>
      ))}
    </>
  );
}
