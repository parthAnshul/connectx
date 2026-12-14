"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import type { ActionResult } from "@/lib/checkins";
import { getDeviceId } from "@/lib/device";
import { doCheckIn, doCheckOut, doExtend, doReportEmpty } from "@/lib/roomPage";

export type FormState = ActionResult | null;

const toForm = (fd: FormData) => Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));

async function run(fd: FormData, fn: typeof doCheckIn): Promise<FormState> {
  const deviceId = await getDeviceId();
  if (!deviceId) return { ok: false, error: "Please reload the page and try again." };
  const f = toForm(fd);
  const r = await fn(getDb(), deviceId, f);
  revalidatePath(`/r/${f.roomId}`);
  revalidatePath("/");
  return r;
}

export async function checkInAction(_: FormState, fd: FormData) {
  return run(fd, doCheckIn);
}
export async function checkOutAction(_: FormState, fd: FormData) {
  return run(fd, doCheckOut);
}
export async function extendAction(_: FormState, fd: FormData) {
  return run(fd, doExtend);
}
export async function reportEmptyAction(_: FormState, fd: FormData) {
  return run(fd, doReportEmpty);
}
