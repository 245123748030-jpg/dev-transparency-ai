/**
 * GitHub webhook ingestion: verify HMAC, dedup by delivery id, enqueue an
 * ingestion job. The ingestion worker pulls commits/PRs from the GitHub API
 * and writes them to Postgres; the worker then triggers an orchestration run
 * (scaffold/langgraph) for the affected repository.
 */

import { Router, type Request, type Response } from "express";
import { verifyWebhookSignature } from "../security/hmac";

export function webhookRouter(deps: {
  webhookSecret: string;
  dedupe: (deliveryId: string) => Promise<boolean>; // false if already seen
  enqueueIngestion: (payload: unknown, eventType: string) => Promise<void>;
}): Router {
  const router = Router();

  router.post("/webhooks/github", async (req: Request, res: Response) => {
    // Capture the raw body before any JSON parsing middleware runs.
    const raw = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!raw) return res.status(400).json({ error: "missing body" });

    if (!verifyWebhookSignature(raw, req.header("x-hub-signature-256"), deps.webhookSecret)) {
      return res.status(401).json({ error: "invalid signature" });
    }

    const deliveryId = req.header("x-github-delivery") ?? "";
    if (!deliveryId) return res.status(400).json({ error: "missing delivery id" });
    if (!(await deps.dedupe(deliveryId))) {
      return res.status(200).json({ ok: true, skipped: "duplicate delivery" });
    }

    const eventType = req.header("x-github-event") ?? "unknown";
    await deps.enqueueIngestion(req.body, eventType);

    // Always ack fast; heavy work happens in the queue.
    return res.status(200).json({ ok: true });
  });

  return router;
}
