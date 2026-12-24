"use client";
import { passkeyClient } from "@better-auth/passkey/client";
import { inferAdditionalFields, twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import type { auth } from "./server";

/** Fired when the server has answered with the challenge for a passkey sign-in. */
export const PASSKEY_CHALLENGE = "el:passkey-challenge";

export const authClient = createAuthClient({
  fetchOptions: {
    onResponse: ({ request }) => {
      if (String(request.url).includes("/passkey/generate-authenticate-options")) window.dispatchEvent(new Event(PASSKEY_CHALLENGE));
    },
  },
  plugins: [
    passkeyClient(),
    twoFactorClient(),
    inferAdditionalFields<typeof auth>(),
  ],
});
