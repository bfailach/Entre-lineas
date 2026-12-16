"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { redirect } from "@/i18n/navigation";
import { actionLocale } from "@/lib/action-locale";
import { getSession } from "@/lib/auth/session";
import { addNote, deleteOwnNote } from "@/lib/reader/marginalia";
import { setReceiptShared } from "@/lib/reader/receipts";
import { awardStamps } from "@/lib/reader/stamps";

async function user(next: string) {
  const session = await getSession();
  if (!session) redirect({ href: { pathname: "/sign-in", query: { next } }, locale: await actionLocale() });
  return session!.user;
}

const noteSchema = z.object({
  copyId: z.uuid(),
  page: z.union([z.literal(""), z.coerce.number().int().min(1).max(5000)]).optional(),
  body: z.string().trim().min(1).max(2000),
});

export type NoteState = { status: "idle" | "approved" | "pending" | "error" };

export async function addNoteAction(_prev: NoteState, form: FormData): Promise<NoteState> {
  const parsed = noteSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "error" };
  const u = await user(`/account/copies/${parsed.data.copyId}`);
  const result = await addNote(u.id, parsed.data.copyId, { page: parsed.data.page ? Number(parsed.data.page) : null, body: parsed.data.body, language: await actionLocale() });
  if (result === "denied" || result === "limit") return { status: "error" };
  await awardStamps(db, u.id);
  refresh();
  return { status: result };
}

export async function deleteNoteAction(form: FormData) {
  const u = await user("/account/copies");
  const id = String(form.get("noteId") ?? "");
  if (z.uuid().safeParse(id).success) await deleteOwnNote(u.id, id);
  refresh();
}

export async function shareReceiptAction(form: FormData) {
  const number = String(form.get("number") ?? "");
  const u = await user(`/account/orders/${number}/receipt`);
  await setReceiptShared(u.id, number, form.get("intent") === "share");
  refresh();
}
