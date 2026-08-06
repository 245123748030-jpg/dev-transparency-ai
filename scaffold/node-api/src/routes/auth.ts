/**
 * GitHub OAuth 2.0 flow. On success:
 *   1. exchange the code for a token,
 *   2. encrypt the token (AES-256-GCM) and store it,
 *   3. issue an RS256 session JWT and set it as an httpOnly cookie.
 */

import { Router, type Request, type Response } from "express";
import { encryptSecret } from "../security/crypto";
import { signSession } from "../security/jwt";

export function authRouter(deps: {
  githubClientId: string;
  githubClientSecret: string;
  aesKey: Buffer;
  jwtPrivateKey: string;
  upsertConnection: (args: {
    userId: string;
    githubUserId: number;
    githubLogin: string;
    accessTokenCipher: string;
    keyVersion: number;
    scopes: string[];
  }) => Promise<{ userId: string }>;
}): Router {
  const router = Router();

  router.get("/auth/github", (_req: Request, res: Response) => {
    const params = new URLSearchParams({
      client_id: deps.githubClientId,
      scope: "repo:read repo:status", // read-only by default (see docs/architecture.md §5)
      redirect_uri: process.env.GITHUB_REDIRECT_URI ?? "http://localhost:4000/auth/github/callback",
    });
    res.redirect(`https://github.com/login/oauth/authorize?${params}`);
  });

  router.get("/auth/github/callback", async (req: Request, res: Response) => {
    const code = String(req.query.code ?? "");
    if (!code) return res.status(400).json({ error: "missing code" });

    // 1. Exchange the authorization code.
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        client_id: deps.githubClientId,
        client_secret: deps.githubClientSecret,
        code,
      }),
    });
    const tokenBody = (await tokenRes.json()) as { access_token?: string; scope?: string };
    if (!tokenBody.access_token) return res.status(502).json({ error: "token exchange failed" });

    // 2. Resolve the GitHub user for this token.
    const userRes = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${tokenBody.access_token}` },
    });
    const githubUser = (await userRes.json()) as { id: number; login: string };

    // 3. Encrypt at rest (never store the plaintext token).
    const cipher = encryptSecret(tokenBody.access_token, deps.aesKey, 1);

    // 4. Upsert connection + issue session JWT.
    const { userId } = await deps.upsertConnection({
      userId: req.session!.userId,
      githubUserId: githubUser.id,
      githubLogin: githubUser.login,
      accessTokenCipher: cipher,
      keyVersion: 1,
      scopes: (tokenBody.scope ?? "").split(",").filter(Boolean),
    });

    const sessionToken = signSession({ sub: userId }, deps.jwtPrivateKey);
    res.cookie("session", sessionToken, { httpOnly: true, sameSite: "lax", secure: true });
    res.redirect("/dashboard");
  });

  return router;
}
