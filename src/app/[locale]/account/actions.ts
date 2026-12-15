"use server";
import { db } from "@/db";
import { auditLog, userSettings } from "@/db/schema";
import { getSession } from "@/lib/auth/session";
import { readerSettingsSchema, type ReaderSettings } from "@/lib/reader-settings";

export async function saveReaderSettings(input: ReaderSettings): Promise<{ ok: boolean }> {
  const session = await getSession();
  if (!session) return { ok: false };
  const parsed = readerSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  await db
    .insert(userSettings)
    .values({ userId: session.user.id, ...parsed.data })
    .onConflictDoUpdate({ target: userSettings.userId, set: { ...parsed.data, updatedAt: new Date() } });
  await db.insert(auditLog).values({ actorUserId: session.user.id, action: "user_settings.update", subjectType: "user", subjectId: session.user.id, metadata: parsed.data });
  return { ok: true };
}
