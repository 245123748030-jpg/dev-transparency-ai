// THIS FILE IS READ ONLY. Do not touch this file unless you are correctly adding a new auth provider in accordance to the vly auth documentation

import { convexAuth } from "@convex-dev/auth/server";
import { Anonymous } from "@convex-dev/auth/providers/Anonymous";
import GitHub from "@auth/core/providers/github";
import { emailOtp } from "./auth/emailOtp";

/**
 * GitHub OAuth — lets a signed-in user connect their GitHub account so Dev
 * Transparency AI can sync real commits and pull requests.
 *
 * Credentials come from the project keys (AUTH_GITHUB_ID / AUTH_GITHUB_SECRET).
 * The `repo` scope is requested so private repositories can be synced too; the
 * access token is stored by Convex Auth in authAccounts.secret and is read by
 * the sync actions in src/convex/sync.ts.
 */
const GitHubProvider = GitHub({
  authorization: {
    params: { scope: "read:user user:email repo" },
  },
});

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [emailOtp, Anonymous, GitHubProvider],
});