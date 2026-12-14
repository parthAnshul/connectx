"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { checkPassword, OPERATOR_COOKIE, SESSION_HOURS, signOperator, verifyOperator } from "@/lib/auth";
import { regenerateCode } from "@/lib/checkins";
import { restoreRoom, retireRoom, saveRoom, setStatusFromForm } from "@/lib/operator";

export type OpState = { ok: boolean; error?: string } | null;
const toForm = (fd: FormData) => Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));

async function requireOperator() {
  const ok = await verifyOperator((await cookies()).get(OPERATOR_COOKIE)?.value, process.env.SESSION_SECRET ?? "");
  if (!ok) redirect("/operator/login");
}

export async function loginAction(_: OpState, fd: FormData): Promise<OpState> {
  if (!process.env.SESSION_SECRET) return { ok: false, error: "SESSION_SECRET is not set on the server." };
  if (!checkPassword(String(fd.get("password") ?? ""), process.env.OPERATOR_PASSWORD)) return { ok: false, error: "Wrong password." };
  (await cookies()).set(OPERATOR_COOKIE, await signOperator(process.env.SESSION_SECRET), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_HOURS * 3600, secure: process.env.NODE_ENV === "production",
  });
  redirect("/operator");
}

export async function logoutAction() {
  (await cookies()).delete(OPERATOR_COOKIE);
  redirect("/operator/login");
}

export async function saveRoomAction(_: OpState, fd: FormData): Promise<OpState> {
  await requireOperator();
  const r = await saveRoom(getDb(), toForm(fd));
  if (!r.ok) return r;
  revalidatePath("/");
  redirect("/operator");
}

export async function setStatusAction(_: OpState, fd: FormData): Promise<OpState> {
  await requireOperator();
  const r = await setStatusFromForm(getDb(), toForm(fd));
  revalidatePath("/operator");
  revalidatePath("/");
  return r;
}

export async function retireAction(fd: FormData) {
  await requireOperator();
  await retireRoom(getDb(), String(fd.get("id")));
  revalidatePath("/operator");
}

export async function restoreAction(fd: FormData) {
  await requireOperator();
  await restoreRoom(getDb(), String(fd.get("id")));
  revalidatePath("/operator");
}

export async function regenerateAction(fd: FormData) {
  await requireOperator();
  await regenerateCode(getDb(), String(fd.get("id")));
  revalidatePath("/operator");
}
