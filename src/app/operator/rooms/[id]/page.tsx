import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { rooms } from "@/db/schema";
import { RoomForm } from "./RoomForm";

export const dynamic = "force-dynamic";

export default async function EditRoom({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let room = null;
  if (id !== "new") {
    if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
    [room] = await getDb().select().from(rooms).where(eq(rooms.id, id));
    if (!room) notFound();
  }
  return (
    <>
      <p>
        <Link href="/operator">← Operator</Link>
      </p>
      <h1>{room ? `Edit ${room.name}` : "Add a room"}</h1>
      <RoomForm
        room={
          room && {
            id: room.id,
            name: room.name,
            seats: room.seats,
            floor: room.floor,
            locationNote: room.locationNote ?? "",
            amenities: room.amenities.join(", "),
          }
        }
      />
    </>
  );
}
