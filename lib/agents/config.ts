/**
 * AI agent worker config: Hugging Face client settings and activity tuning knobs.
 * All tuning knobs are env-overridable so cadence/cost can be adjusted without a code change.
 */

const num = (v: string | undefined, fallback: number): number => {
  const n = v ? parseFloat(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
};

export const agentsConfig = {
  huggingFace: {
    apiKey: process.env.HF_TOKEN ?? "",
    baseUrl: process.env.HF_BASE_URL ?? "https://router.huggingface.co/v1",
    model: process.env.HF_MODEL ?? "meta-llama/Llama-3.1-8B-Instruct:cheapest",
  },

  /** How often the worker wakes up to do a batch of work, in ms. */
  tickIntervalMs: num(process.env.AGENTS_TICK_INTERVAL_MS, 2 * 60 * 1000),

  /** How many ambient (spontaneous) persona actions to attempt per tick. */
  ambientBatchSize: num(process.env.AGENTS_AMBIENT_BATCH_SIZE, 6),

  /** How many reactive replies (to real users) to attempt per tick. */
  reactiveBatchSize: num(process.env.AGENTS_REACTIVE_BATCH_SIZE, 4),

  /** Minimum/maximum hours a persona waits between ambient actions (randomized per pick, so
   * activity doesn't clump into a rigid cadence). */
  ambientCooldownMinHours: num(process.env.AGENTS_AMBIENT_COOLDOWN_MIN_HOURS, 6),
  ambientCooldownMaxHours: num(process.env.AGENTS_AMBIENT_COOLDOWN_MAX_HOURS, 72),

  /** Don't react to a post younger than this (simulates a human noticing it in their feed
   * over time, not an instant bot reply) or older than this (stale — a real person has
   * moved on). Posts have no tight SLA, so this stays leisurely. */
  postReactiveMinAgeMs: num(process.env.AGENTS_REACTIVE_MIN_AGE_MS, 2 * 60 * 1000),
  postReactiveMaxAgeMs: num(process.env.AGENTS_REACTIVE_MAX_AGE_MS, 30 * 60 * 1000),

  /** Fast loop cadence for time-sensitive reactions (DM replies, connection accepts) — runs
   * much more often than the ambient/post loop since these have tight SLAs. */
  fastTickIntervalMs: num(process.env.AGENTS_FAST_TICK_INTERVAL_MS, 15 * 1000),

  /** DM replies: must land well under 3 minutes. minDelay keeps it from being instant;
   * forceReplyAfter guarantees it fires before the SLA even in the worst-case scheduling
   * slop; perTickChance adds natural variance in exactly when within that window it fires. */
  messageMinDelayMs: num(process.env.AGENTS_MESSAGE_MIN_DELAY_MS, 10 * 1000),
  messageForceReplyAfterMs: num(process.env.AGENTS_MESSAGE_FORCE_REPLY_AFTER_MS, 90 * 1000),
  messagePerTickReplyChance: num(process.env.AGENTS_MESSAGE_PER_TICK_CHANCE, 0.5),

  /** Connection accepts: must land well under 1 minute. Same min-delay/force/chance shape as
   * messages, just tighter, and no LLM call needed (accept/decline is a coin flip, not
   * generated text), keeping latency minimal. */
  connectionMinDelayMs: num(process.env.AGENTS_CONNECTION_MIN_DELAY_MS, 3 * 1000),
  connectionForceDecideAfterMs: num(process.env.AGENTS_CONNECTION_FORCE_DECIDE_AFTER_MS, 35 * 1000),
  connectionPerTickDecideChance: num(process.env.AGENTS_CONNECTION_PER_TICK_CHANCE, 0.5),
  connectionAcceptRate: num(process.env.AGENTS_CONNECTION_ACCEPT_RATE, 0.92),

  /** No LLM call, so no cost reason to throttle this like messages/posts — a much larger
   * batch means a backlog (e.g. after the worker was offline a while) drains in one or two
   * fast ticks instead of gradually starving brand-new requests behind it. */
  connectionBatchSize: num(process.env.AGENTS_CONNECTION_BATCH_SIZE, 50),
} as const;
