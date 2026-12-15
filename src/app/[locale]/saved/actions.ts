"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { actionLocale } from "@/lib/action-locale";
import { getSession } from "@/lib/auth/session";
import { toMinor } from "@/lib/money";
import { deleteAlert, upsertAlert } from "@/lib/reader/alerts";
import { createList, deleteList, moveItem, removeItem, setListPublic, toggleSaved } from "@/lib/reader/saved";

async function userOr(next: string) {
  const session = await getSession();
  if (!session) redirect({ href: { pathname: "/sign-in", query: { next } }, locale: await actionLocale() });
  return session!.user;
}

const uuid = z.uuid();
const back = (form: FormData) => {
  const r = String(form.get("back") ?? "/saved");
  return /^\/[\w\-/]*$/.test(r) ? r : "/saved";
};

export async function toggleSaveAction(form: FormData) {
  const user = await userOr(back(form));
  const editionId = String(form.get("editionId") ?? "");
  if (!uuid.safeParse(editionId).success) return;
  await toggleSaved(user.id, editionId);
  refresh();
}

const alertSchema = z.object({
  editionId: z.uuid(),
  maxPrice: z.union([z.literal(""), z.coerce.number().int().min(1000).max(50_000_000)]).optional(),
  usedOk: z.literal("on").optional(),
  notesOnly: z.literal("on").optional(),
});

export async function saveAlertAction(form: FormData) {
  const user = await userOr(back(form));
  const parsed = alertSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const d = parsed.data;
  await upsertAlert(user.id, {
    editionId: d.editionId,
    maxPriceMinor: d.maxPrice ? toMinor(Number(d.maxPrice)) : null,
    usedOk: d.usedOk === "on",
    withMarginaliaOnly: d.notesOnly === "on",
  });
  refresh();
}

export async function deleteAlertAction(form: FormData) {
  const user = await userOr(back(form));
  const editionId = String(form.get("editionId") ?? "");
  if (uuid.safeParse(editionId).success) await deleteAlert(user.id, editionId);
  refresh();
}

export async function createListAction(form: FormData) {
  const user = await userOr("/saved");
  const name = String(form.get("name") ?? "").trim().slice(0, 60);
  if (!name) return;
  const id = await createList(user.id, name);
  redirect({ href: id ? { pathname: "/saved", query: { list: id } } : "/saved", locale: await actionLocale() });
}

export async function listSettingsAction(form: FormData) {
  const user = await userOr("/saved");
  const listId = String(form.get("listId") ?? "");
  if (!uuid.safeParse(listId).success) return;
  if (form.get("intent") === "delete") {
    await deleteList(user.id, listId);
    redirect({ href: "/saved", locale: await actionLocale() });
  }
  await setListPublic(user.id, listId, form.get("intent") === "share");
  refresh();
}

export async function itemAction(form: FormData) {
  const user = await userOr("/saved");
  const listId = String(form.get("listId") ?? "");
  const editionId = String(form.get("editionId") ?? "");
  const to = String(form.get("to") ?? "");
  if (!uuid.safeParse(listId).success || !uuid.safeParse(editionId).success) return;
  if (form.get("intent") === "move" && uuid.safeParse(to).success) await moveItem(user.id, editionId, listId, to);
  else await removeItem(user.id, listId, editionId);
  refresh();
}
