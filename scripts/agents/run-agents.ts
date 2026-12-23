/**
 * Long-running local dev worker: runs two independent loops.
 *   - fast loop (default every 15s): DM replies (<3 min SLA) and connection-request
 *     responses (<1 min SLA) — time-sensitive, so it needs a tight cadence.
 *   - ambient loop (default every 2 min): spontaneous persona posts/comments/upvotes and
 *     replies to real-user posts — no tight SLA, so it can run infrequently.
 * Start with `npx tsx scripts/agents/run-agents.ts` and leave it running.
 *
 * In production these same tick functions should be called from Vercel Cron routes instead
 * of infinite loops, since serverless functions can't run forever. Note Vercel Cron's
 * minimum granularity is 1 minute, so the fast loop's sub-minute SLA only holds locally —
 * hitting it in production needs a always-on runtime (e.g. a small persistent worker/queue)
 * rather than cron.
 */
import { agentsConfig } from "../../lib/agents/config";
import { agentsLogger } from "../../lib/agents/logger";
import { runAmbientTick, runFastReactiveTick } from "../../lib/agents/actions";

let stopping = false;
process.on("SIGINT", () => { stopping = true; agentsLogger.info("shutting down after current ticks..."); });
process.on("SIGTERM", () => { stopping = true; agentsLogger.info("shutting down after current ticks..."); });

async function loop(name: string, intervalMs: number, tick: () => Promise<unknown>) {
  while (!stopping) {
    const startedAt = Date.now();
    try {
      await tick();
    } catch (err) {
      agentsLogger.error(`${name} loop tick failed`, { err: err instanceof Error ? err.message : String(err) });
    }
    const wait = Math.max(0, intervalMs - (Date.now() - startedAt));
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}

async function main() {
  if (!agentsConfig.huggingFace.apiKey) {
    agentsLogger.error("HF_TOKEN not set — refusing to start");
    process.exit(1);
  }
  agentsLogger.info("agent worker starting", {
    fastTickIntervalMs: agentsConfig.fastTickIntervalMs,
    ambientTickIntervalMs: agentsConfig.tickIntervalMs,
    model: agentsConfig.huggingFace.model,
  });

  await Promise.all([
    loop("fast-reactive", agentsConfig.fastTickIntervalMs, runFastReactiveTick),
    loop("ambient", agentsConfig.tickIntervalMs, runAmbientTick),
  ]);

  agentsLogger.info("agent worker stopped");
}

main();
