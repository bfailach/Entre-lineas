import { EMPTY_SUGGESTIONS, suggest } from "@/lib/catalog/suggest";

/** As-you-type suggestions for the header search box. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  const body = q.length >= 2 ? await suggest(q) : EMPTY_SUGGESTIONS;
  return Response.json(body, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
}
