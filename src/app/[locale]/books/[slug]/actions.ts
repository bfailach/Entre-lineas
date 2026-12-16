"use server";
import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import { actionLocale } from "@/lib/action-locale";
import { getSession } from "@/lib/auth/session";
import { editionSlug, reportReview, saveReview, voteHelpful } from "@/lib/reader/reviews";
import { awardStamps } from "@/lib/reader/stamps";

async function userOr(slug: string) {
  const session = await getSession();
  if (!session) redirect({ href: { pathname: "/sign-in", query: { next: `/books/${slug}` } }, locale: await actionLocale() });
  return session!.user;
}

const reviewSchema = z.object({
  editionId: z.uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional().default(""),
  body: z.string().trim().max(4000).optional().default(""),
});

export type ReviewState = { status: "idle" | "published" | "pending" | "error" };

export async function saveReviewAction(_prev: ReviewState, form: FormData): Promise<ReviewState> {
  const parsed = reviewSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "error" };
  const slug = await editionSlug(parsed.data.editionId);
  if (!slug) return { status: "error" };
  const user = await userOr(slug);
  const status = await saveReview(user.id, parsed.data.editionId, { ...parsed.data, language: await actionLocale() });
  await awardStamps(db, user.id);
  await db.insert(auditLog).values({ actorUserId: user.id, action: "review.save", subjectType: "edition", subjectId: parsed.data.editionId, metadata: { rating: parsed.data.rating, status } });
  updateTag(`book:${slug}`);
  return { status };
}

export async function helpfulAction(form: FormData) {
  const slug = String(form.get("slug") ?? "");
  const user = await userOr(slug);
  const reviewId = String(form.get("reviewId") ?? "");
  if (!z.uuid().safeParse(reviewId).success) return;
  if (await voteHelpful(user.id, reviewId)) updateTag(`book:${slug}`);
  else refresh();
}

export async function reportAction(_prev: boolean, form: FormData): Promise<boolean> {
  const slug = String(form.get("slug") ?? "");
  const user = await userOr(slug);
  const reviewId = String(form.get("reviewId") ?? "");
  if (!z.uuid().safeParse(reviewId).success) return false;
  await reportReview(user.id, reviewId);
  return true;
}
