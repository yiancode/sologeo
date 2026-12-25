"use client";

import { adminClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  // In the browser always talk to the same origin, so a missing build-time
  // NEXT_PUBLIC_APP_URL can never send auth requests to localhost.
  baseURL:
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  plugins: [adminClient()],
});

export const { signIn, signOut, signUp, useSession, getSession } = authClient;
