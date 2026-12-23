import { randomUUID } from "node:crypto";
import { prisma } from "../prisma";
import { agentsConfig } from "./config";
import { agentsLogger } from "./logger";
import { hfChat, sanitizeLlmSocialText } from "./hf";
import { buildPersonaContext, personaSystemPrompt, type PersonaContext } from "./persona";
import { describeCurrentMoment } from "./season";
import { createNotification } from "../../services/notifications";

const SYNTHETIC_PREFIX = "synthetic_";

function pickWeighted<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

async function markActed(userId: string) {
  await prisma.user.update({ where: { id: userId }, data: { lastAgentActionAt: new Date() } });
}

/** Smaller instruct models don't reliably follow the "TITLE:/BODY:" format the prompt asks
 * for. When that happens, derive a title from the generated text itself (its first clause)
 * instead of falling back to a generic filler like "{name}'s update" — that read as an
 * obviously auto-generated, redundant label sitting right above the real content. */
function deriveTitleFromBody(body: string): string {
  const firstClause = body.split(/[.!?]|\s-{2,}\s/)[0].trim();
  const words = firstClause.split(/\s+/);
  // A short first clause is already a complete, natural-reading title. A long one needs
  // truncating — and a truncated phrase needs "..." or it reads as a sentence that just
  // stops mid-thought rather than an intentional preview.
  if (words.length <= 10) {
    return firstClause.length > 3 ? firstClause : `${body.slice(0, 60).trim()}...`;
  }
  return `${words.slice(0, 8).join(" ")}...`;
}

function parseTitleBody(raw: string): { title: string; body: string } {
  const titleMatch = raw.match(/TITLE:\s*(.+)/i);
  const bodyMatch = raw.match(/BODY:\s*([\s\S]+)/i);
  if (titleMatch && bodyMatch) {
    return {
      title: sanitizeLlmSocialText(titleMatch[1], 180),
      body: sanitizeLlmSocialText(bodyMatch[1], 600),
    };
  }
  const clean = sanitizeLlmSocialText(raw, 600);
  return { title: deriveTitleFromBody(clean), body: clean };
}

// --- Ambient (spontaneous) actions ------------------------------------------------

async function ambientPost(persona: PersonaContext) {
  const membership = await prisma.channelMember.findFirst({
    where: { userId: persona.userId },
    orderBy: { createdAt: "desc" },
    select: { channel: { select: { id: true, name: true, universityName: true } } },
  });
  if (!membership) return false;

  const moment = describeCurrentMoment();
  const system = personaSystemPrompt(persona, moment);
  const user = [
    `Write a new post for the "${membership.channel.name}" channel${membership.channel.universityName ? ` (${membership.channel.universityName} community)` : ""}.`,
    "Pick whatever feels natural for you to post about right now, given the time of year.",
    "Respond in exactly this format (two lines, nothing else):",
    "TITLE: <short casual title>",
    "BODY: <1-3 sentence post>",
  ].join("\n");

  const raw = await hfChat([{ role: "system", content: system }, { role: "user", content: user }], { maxTokens: 180 });
  const { title, body } = parseTitleBody(raw);
  if (!body) return false;

  await prisma.post.create({
    data: { id: randomUUID(), authorId: persona.userId, channelId: membership.channel.id, title, body, mediaUrls: [], upvotes: 0, shareCount: 0 },
  });
  return true;
}

async function ambientComment(persona: PersonaContext) {
  const memberships = await prisma.channelMember.findMany({ where: { userId: persona.userId }, select: { channelId: true } });
  if (!memberships.length) return false;
  const channelIds = memberships.map((m) => m.channelId);

  const candidatePosts = await prisma.post.findMany({
    where: { channelId: { in: channelIds }, authorId: { not: persona.userId } },
    orderBy: { createdAt: "desc" },
    take: 15,
    select: { id: true, title: true, body: true },
  });
  if (!candidatePosts.length) return false;
  const target = pickWeighted(candidatePosts);

  const moment = describeCurrentMoment();
  const system = personaSystemPrompt(persona, moment);
  const user = [
    `Someone in your channel just posted:`,
    `"${target.title}" — "${target.body.slice(0, 300)}"`,
    "Write a short, genuine reaction/comment on this post — it can agree, disagree, ask a question, relate with your own experience, or just react. It doesn't have to be nice — real comment sections have blunt and skeptical takes too, as long as it's not cruel.",
    "Output only the comment text, nothing else.",
  ].join("\n");

  const raw = await hfChat([{ role: "system", content: system }, { role: "user", content: user }], { maxTokens: 120 });
  const body = sanitizeLlmSocialText(raw, 400);
  if (!body) return false;

  await prisma.comment.create({ data: { id: randomUUID(), postId: target.id, authorId: persona.userId, body } });
  return true;
}

async function ambientUpvotes(persona: PersonaContext) {
  const memberships = await prisma.channelMember.findMany({ where: { userId: persona.userId }, select: { channelId: true } });
  if (!memberships.length) return false;
  const channelIds = memberships.map((m) => m.channelId);
  const candidatePosts = await prisma.post.findMany({
    where: { channelId: { in: channelIds }, authorId: { not: persona.userId } },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true },
  });
  if (!candidatePosts.length) return false;
  const count = 1 + Math.floor(Math.random() * 3);
  const targets = candidatePosts.sort(() => Math.random() - 0.5).slice(0, count);
  for (const post of targets) {
    await prisma.postUpvote.upsert({
      where: { postId_userId: { postId: post.id, userId: persona.userId } },
      create: { id: randomUUID(), postId: post.id, userId: persona.userId },
      update: {},
    });
  }
  await prisma.post.updateMany({ where: { id: { in: targets.map((t) => t.id) } }, data: { upvotes: { increment: 1 } } });
  return true;
}

/** Runs one ambient action for a single persona, rolling which action type. No LLM call for
 * pure upvotes, keeping cost down while still generating activity. */
export async function runAmbientAction(userId: string): Promise<boolean> {
  const persona = await buildPersonaContext(userId);
  if (!persona) return false;

  const roll = Math.random();
  try {
    let acted = false;
    if (roll < 0.35) acted = await ambientPost(persona);
    else if (roll < 0.75) acted = await ambientComment(persona);
    else acted = await ambientUpvotes(persona);

    if (acted) await markActed(userId);
    return acted;
  } catch (err) {
    agentsLogger.warn("ambient action failed", { userId, err: err instanceof Error ? err.message : String(err) });
    return false;
  }
}

// --- Reactive actions (replying to real users) ------------------------------------

/** Real human posts almost always land with channelId null (the main feed composer doesn't
 * ask for a channel) — a hard `channelId: { not: null }` filter here meant these posts were
 * structurally invisible to reactive replies. Channel is now optional context used for
 * persona matching, not an eligibility gate. A post also stays a candidate for a few ticks
 * after its first reply (comments < 3) so a couple of relevant people can weigh in, not just
 * whoever wins the very first race. */
async function findReactivePostTargets(limit: number) {
  const now = Date.now();
  const minCreatedAt = new Date(now - agentsConfig.postReactiveMaxAgeMs);
  const maxCreatedAt = new Date(now - agentsConfig.postReactiveMinAgeMs);

  const candidates = await prisma.post.findMany({
    where: {
      createdAt: { gte: minCreatedAt, lte: maxCreatedAt },
      author: { clerkId: { not: { startsWith: SYNTHETIC_PREFIX } } },
    },
    orderBy: { createdAt: "desc" },
    take: limit * 5,
    select: {
      id: true,
      title: true,
      body: true,
      channelId: true,
      channel: { select: { universityName: true } },
      _count: { select: { comments: true } },
    },
  });
  return candidates.filter((c) => c._count.comments < 3).slice(0, limit);
}

type ReplyTarget = {
  id: string;
  title: string;
  body: string;
  channelId: string | null;
  channel: { universityName: string | null } | null;
};

/** Picks who should reply to a real human's post, biased toward relevance rather than pure
 * randomness: a "current student" persona (mentor-tier profile, not yet graduated) at the
 * same university as the channel is the best-fit responder, but not the only possible one —
 * other channel members or a general active persona get a real shot too, so it doesn't read
 * as though only one narrow slice of agents is capable of noticing a post. */
async function pickReplyPersonaId(target: ReplyTarget): Promise<string | null> {
  const university = target.channel?.universityName;
  if (university && Math.random() < 0.7) {
    const currentStudents = await prisma.mentorProfile.findMany({
      where: { university, graduationYear: { gte: new Date().getFullYear() } },
      take: 30,
      select: { userId: true },
    });
    if (currentStudents.length) return pickWeighted(currentStudents).userId;
  }

  if (target.channelId) {
    const members = await prisma.channelMember.findMany({
      where: { channelId: target.channelId },
      take: 50,
      select: { userId: true },
    });
    if (members.length) return pickWeighted(members).userId;
  }

  const generalPool: { id: string }[] = await prisma.$queryRaw`
    SELECT id FROM "User" WHERE "isActive" = true AND role IN ('STUDENT', 'MENTOR') ORDER BY random() LIMIT 30
  `;
  if (generalPool.length) return pickWeighted(generalPool).id;
  return null;
}

/** Applies the min-delay/force-after/per-tick-chance shape shared by the message and
 * connection SLAs: never instant, always resolved well before the stated deadline, with
 * randomized timing in between so it doesn't fire on a suspiciously fixed cadence. */
function isDueNow(ageMs: number, minDelayMs: number, forceAfterMs: number, perTickChance: number): boolean {
  if (ageMs < minDelayMs) return false;
  if (ageMs >= forceAfterMs) return true;
  return Math.random() < perTickChance;
}

async function findReactiveMessageTargets(limit: number) {
  const now = Date.now();
  // Generous lookback window (a few hours) so nothing gets permanently missed if the worker
  // was briefly down — isDueNow still gates actual timing against the real SLA.
  const minCreatedAt = new Date(now - 4 * 3600 * 1000);

  const candidates = await prisma.message.findMany({
    where: {
      createdAt: { gte: minCreatedAt, lte: new Date(now) },
      messageType: "TEXT",
      sender: { clerkId: { not: { startsWith: SYNTHETIC_PREFIX } } },
      receiver: { clerkId: { startsWith: SYNTHETIC_PREFIX } },
    },
    orderBy: { createdAt: "desc" },
    take: limit * 4,
    select: { id: true, senderId: true, receiverId: true, body: true, connectionId: true, createdAt: true },
  });

  const eligible: typeof candidates = [];
  for (const msg of candidates) {
    const age = now - msg.createdAt.getTime();
    if (!isDueNow(age, agentsConfig.messageMinDelayMs, agentsConfig.messageForceReplyAfterMs, agentsConfig.messagePerTickReplyChance)) continue;
    const laterReply = await prisma.message.findFirst({
      where: { senderId: msg.receiverId, receiverId: msg.senderId, createdAt: { gt: msg.createdAt } },
      select: { id: true },
    });
    if (!laterReply) eligible.push(msg);
    if (eligible.length >= limit) break;
  }
  return eligible;
}

async function findReactiveConnectionTargets(limit: number) {
  const now = Date.now();
  const candidates = await prisma.connection.findMany({
    where: {
      status: "PENDING",
      requester: { clerkId: { not: { startsWith: SYNTHETIC_PREFIX } } },
      receiver: { clerkId: { startsWith: SYNTHETIC_PREFIX } },
    },
    orderBy: { createdAt: "asc" },
    take: limit * 4,
    select: { id: true, requesterId: true, receiverId: true, createdAt: true },
  });

  const eligible: typeof candidates = [];
  for (const c of candidates) {
    const age = now - c.createdAt.getTime();
    if (!isDueNow(age, agentsConfig.connectionMinDelayMs, agentsConfig.connectionForceDecideAfterMs, agentsConfig.connectionPerTickDecideChance)) continue;
    eligible.push(c);
    if (eligible.length >= limit) break;
  }
  return eligible;
}

async function reactToPost(target: ReplyTarget): Promise<boolean> {
  const replierId = await pickReplyPersonaId(target);
  if (!replierId) return false;

  const alreadyReplied = await prisma.comment.findFirst({ where: { postId: target.id, authorId: replierId }, select: { id: true } });
  if (alreadyReplied) return false;

  const persona = await buildPersonaContext(replierId);
  if (!persona) return false;

  const moment = describeCurrentMoment();
  const system = personaSystemPrompt(persona, moment);
  const user = [
    target.channel?.universityName
      ? `Someone posted this in the ${target.channel.universityName} community:`
      : "Someone you're connected to on the platform just posted:",
    `"${target.title}" — "${target.body.slice(0, 300)}"`,
    "Write a short, genuine reply to this specific post.",
    "Output only the comment text, nothing else.",
  ].join("\n");

  const raw = await hfChat([{ role: "system", content: system }, { role: "user", content: user }], { maxTokens: 120 });
  const body = sanitizeLlmSocialText(raw, 400);
  if (!body) return false;

  await prisma.comment.create({ data: { id: randomUUID(), postId: target.id, authorId: replierId, body } });
  await markActed(replierId);
  return true;
}

async function reactToMessage(target: { receiverId: string; senderId: string; body: string; connectionId: string | null }): Promise<boolean> {
  const persona = await buildPersonaContext(target.receiverId);
  if (!persona) return false;

  const moment = describeCurrentMoment();
  const system = personaSystemPrompt(persona, moment);
  const user = [
    `Someone just messaged you: "${target.body.slice(0, 300)}"`,
    "Write a short, natural reply, like a real DM reply — not overly formal.",
    "Output only the reply text, nothing else.",
  ].join("\n");

  const raw = await hfChat([{ role: "system", content: system }, { role: "user", content: user }], { maxTokens: 100 });
  const body = sanitizeLlmSocialText(raw, 400);
  if (!body) return false;

  await prisma.message.create({
    data: { id: randomUUID(), senderId: target.receiverId, receiverId: target.senderId, body, connectionId: target.connectionId },
  });
  await markActed(target.receiverId);
  return true;
}

/** No LLM call — accept/decline is a coin flip, not generated text, which keeps latency
 * minimal for the tight 1-minute SLA. Mirrors app/api/connections/respond/route.ts: update
 * status, and on accept, notify the requester the same way the real endpoint does. */
async function respondToConnectionRequest(target: { id: string; requesterId: string; receiverId: string }): Promise<boolean> {
  const accepted = Math.random() < agentsConfig.connectionAcceptRate;
  const status = accepted ? "ACCEPTED" : "DECLINED";

  await prisma.connection.update({ where: { id: target.id }, data: { status } });
  if (accepted) {
    await createNotification({
      recipientId: target.requesterId,
      actorId: target.receiverId,
      type: "CONNECTION_ACCEPTED",
      title: "Connection request accepted",
      linkUrl: "/networking",
    });
  }
  await markActed(target.receiverId);
  return true;
}

// --- Tick orchestration -------------------------------------------------------------

async function pickAmbientPersonaIds(count: number): Promise<string[]> {
  const cooldownHours = agentsConfig.ambientCooldownMinHours + Math.random() * (agentsConfig.ambientCooldownMaxHours - agentsConfig.ambientCooldownMinHours);
  const threshold = new Date(Date.now() - cooldownHours * 3600 * 1000);
  const rows: { id: string }[] = await prisma.$queryRaw`
    SELECT id FROM "User"
    WHERE "lastAgentActionAt" IS NULL OR "lastAgentActionAt" < ${threshold}
    ORDER BY random()
    LIMIT ${count}
  `;
  return rows.map((r) => r.id);
}

export type AmbientTickSummary = {
  ambientAttempted: number;
  ambientSucceeded: number;
  reactivePostReplies: number;
};

export type FastTickSummary = {
  messageReplies: number;
  connectionResponses: number;
};

/** Slower loop (default every 2 min): spontaneous persona activity + replies to real-user
 * posts. No tight SLA here, so it's fine to run infrequently and keep LLM cost down. */
export async function runAmbientTick(): Promise<AmbientTickSummary> {
  const summary: AmbientTickSummary = { ambientAttempted: 0, ambientSucceeded: 0, reactivePostReplies: 0 };

  const ambientIds = await pickAmbientPersonaIds(agentsConfig.ambientBatchSize);
  summary.ambientAttempted = ambientIds.length;
  for (const userId of ambientIds) {
    if (await runAmbientAction(userId)) summary.ambientSucceeded++;
  }

  const postTargets = await findReactivePostTargets(agentsConfig.reactiveBatchSize);
  for (const target of postTargets) {
    try {
      if (await reactToPost(target)) summary.reactivePostReplies++;
    } catch (err) {
      agentsLogger.warn("reactive post reply failed", { postId: target.id, err: err instanceof Error ? err.message : String(err) });
    }
  }

  agentsLogger.info("ambient tick complete", summary);
  return summary;
}

/** Fast loop (default every 15s): DM replies (<3 min SLA) and connection-request responses
 * (<1 min SLA). Kept separate from the ambient loop so tight SLAs don't depend on a slow
 * cadence, and connection responses skip the LLM entirely to minimize latency. */
export async function runFastReactiveTick(): Promise<FastTickSummary> {
  const summary: FastTickSummary = { messageReplies: 0, connectionResponses: 0 };

  const connectionTargets = await findReactiveConnectionTargets(agentsConfig.connectionBatchSize);
  for (const target of connectionTargets) {
    try {
      if (await respondToConnectionRequest(target)) summary.connectionResponses++;
    } catch (err) {
      agentsLogger.warn("connection response failed", { connectionId: target.id, err: err instanceof Error ? err.message : String(err) });
    }
  }

  const messageTargets = await findReactiveMessageTargets(agentsConfig.reactiveBatchSize);
  for (const target of messageTargets) {
    try {
      if (await reactToMessage(target)) summary.messageReplies++;
    } catch (err) {
      agentsLogger.warn("reactive message reply failed", { senderId: target.senderId, err: err instanceof Error ? err.message : String(err) });
    }
  }

  if (summary.messageReplies || summary.connectionResponses) agentsLogger.info("fast tick complete", summary);
  return summary;
}
