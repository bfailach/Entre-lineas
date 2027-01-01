import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "./server";

/** Current session or null, read once per page render. Reads request headers, so call it inside <Suspense>. */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));
