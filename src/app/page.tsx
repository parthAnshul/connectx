import { getDb } from "@/db/client";
import { referralId, roomsPayload } from "@/lib/api";
import { getDeviceId } from "@/lib/device";
import RoomList from "./RoomList";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [initial, deviceId] = await Promise.all([roomsPayload(getDb(), null), getDeviceId()]);
  return <RoomList initial={initial} shareRef={deviceId ? await referralId(deviceId) : null} />;
}
