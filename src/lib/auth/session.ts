import "server-only";
import { headers } from "next/headers";
import { auth } from "./server";

/** Current session or null. Reads request headers, so call it inside <Suspense>. */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}
