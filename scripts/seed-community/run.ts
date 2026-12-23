import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient, Prisma } from "@prisma/client";
import {
  FIRST_NAMES, LAST_NAMES, COUNTRIES, MAJORS, UNIVERSITIES,
  CHANNEL_TOPIC_BASE, CHANNEL_SUFFIXES, CHANNEL_UNIVERSITY_TAGS,
  VOICE_ARCHETYPES, ACHIEVEMENT_POOL, type VoiceArchetype
} from "./data";
import { makeRng, pick, pickN, chance, buildPost, buildComment, buildDm, buildReview, slugifyChannel } from "./content";
import { bulkCreateClerkUsers, type PersonaSeed } from "./clerk";

const TARGET_USER_COUNT = Number(process.env.SEED_USER_COUNT || 25000);
const SEED = Number(process.env.SEED_RNG || 42);
const CLERK_SECRET_KEY = process.env.CLERK_SECRET_KEY;
// Clerk development instances hard-cap at 100 total users (unrelated to billing).
// Only this many synthetic personas get real, loggable Clerk accounts; the rest get
// placeholder clerkIds — they exist fully as DB rows (posts, comments, etc.) but can't
// sign in. Kept safely under 100 to leave room for the real accounts already on this
// instance (checked via GET /v1/users/count before running).
const REAL_ACCOUNT_COUNT = Number(process.env.SEED_REAL_ACCOUNT_COUNT || 90);

if (!CLERK_SECRET_KEY) {
  throw new Error("CLERK_SECRET_KEY env var required");
}

const prisma = new PrismaClient();
const rng = makeRng(SEED);

const NOW = new Date();
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const START = new Date(NOW.getTime() - YEAR_MS);

/** Weighted toward recent dates, simulating organic growth over the year. */
function growthDate(): Date {
  const t = Math.pow(rng(), 0.6); // skew toward 1 (recent)
  return new Date(START.getTime() + t * YEAR_MS);
}
function dateBetween(start: Date, end: Date): Date {
  if (end <= start) return start;
  return new Date(start.getTime() + rng() * (end.getTime() - start.getTime()));
}

type ActivityTier = "power" | "regular" | "occasional" | "lurker";
function pickTier(): ActivityTier {
  const r = rng();
  if (r < 0.03) return "power";
  if (r < 0.18) return "regular";
  if (r < 0.5) return "occasional";
  return "lurker";
}

type Persona = {
  index: number;
  firstName: string;
  lastName: string;
  fullName: string;
  role: "STUDENT" | "MENTOR";
  country: string;
  major: string;
  voice: VoiceArchetype;
  tier: ActivityTier;
  joinedAt: Date;
  bio: string;
};

function buildPersonas(count: number): Persona[] {
  const personas: Persona[] = [];
  for (let i = 0; i < count; i++) {
    const firstName = pick(rng, FIRST_NAMES);
    const lastName = pick(rng, LAST_NAMES);
    const role: Persona["role"] = rng() < 0.1 ? "MENTOR" : "STUDENT";
    const major = pick(rng, MAJORS);
    const country = pick(rng, COUNTRIES);
    const voice = pick(rng, VOICE_ARCHETYPES);
    const tier = pickTier();
    const joinedAt = growthDate();
    const bioTemplates = [
      `${major} ${role === "MENTOR" ? "grad" : "student"} from ${country}. ${pick(rng, ["Always down to talk shop.", "DM me anytime.", "Here to learn and help where I can.", "Trying to figure it all out like everyone else.", "Happy to compare notes."])}`,
      `${role === "MENTOR" ? "Mentoring" : "Studying"} ${major.toLowerCase()}. ${pick(rng, ["Coffee enthusiast.", "Perpetually behind on sleep.", "Ask me about my research.", "Open to feedback.", "Big fan of office hours."])}`,
      `${country} → ${pick(rng, UNIVERSITIES)}. ${major}.`,
    ];
    personas.push({
      index: i, firstName, lastName, fullName: `${firstName} ${lastName}`,
      role, country, major, voice, tier, joinedAt,
      bio: pick(rng, bioTemplates)
    });
  }
  return personas;
}

async function insertBatched<T>(label: string, rows: T[], size: number, fn: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size);
    await fn(chunk);
    process.stdout.write(`  ${label}: ${Math.min(i + size, rows.length)}/${rows.length}\r`);
  }
  process.stdout.write(`  ${label}: ${rows.length}/${rows.length} done\n`);
}

function weightedPostCount(tier: ActivityTier): number {
  switch (tier) {
    case "power": return 5 + Math.floor(rng() * 30);
    case "regular": return Math.floor(rng() * 6);
    case "occasional": return chance(rng, 0.35) ? 1 + Math.floor(rng() * 2) : 0;
    case "lurker": return chance(rng, 0.06) ? 1 : 0;
  }
}
function weightedConnectionCount(tier: ActivityTier): number {
  switch (tier) {
    case "power": return 8 + Math.floor(rng() * 20);
    case "regular": return 3 + Math.floor(rng() * 10);
    case "occasional": return Math.floor(rng() * 6);
    case "lurker": return chance(rng, 0.4) ? Math.floor(rng() * 3) : 0;
  }
}

async function main() {
  console.log(`=== Conitibi synthetic community seed ===`);
  console.log(`Target users: ${TARGET_USER_COUNT}, seed: ${SEED}`);

  // 1. Personas + Clerk accounts -------------------------------------------------
  console.log(`\n[1/9] Generating personas...`);
  const personas = buildPersonas(TARGET_USER_COUNT);

  // Only a curated subset gets a real, loggable Clerk account (dev-instance hard cap
  // is 100 total users, shared with any pre-existing real accounts on this instance).
  // Prioritize a diverse, interesting sample — power users and mentors — over an
  // arbitrary "first N" slice, since these are the accounts someone will actually log
  // into and look at.
  const powerAndMentors = personas.filter((p) => p.tier === "power" || p.role === "MENTOR");
  const rest = personas.filter((p) => p.tier !== "power" && p.role !== "MENTOR");
  const realAccountPersonas = [...powerAndMentors, ...rest].slice(0, REAL_ACCOUNT_COUNT);
  const realAccountIndices = new Set(realAccountPersonas.map((p) => p.index));

  console.log(`[2/9] Creating ${realAccountPersonas.length} real Clerk accounts (rate-limited, resumable)...`);
  const clerkMap = await bulkCreateClerkUsers(
    CLERK_SECRET_KEY!,
    realAccountPersonas.map((p): PersonaSeed => ({ index: p.index, firstName: p.firstName, lastName: p.lastName })),
    (done, total) => process.stdout.write(`  Clerk accounts: ${done}/${total}\r`)
  );
  console.log(`\n  Real Clerk accounts ready: ${clerkMap.size}/${realAccountPersonas.length}`);

  // 2. Users + profiles ------------------------------------------------------------
  console.log(`[3/9] Inserting Users + profiles...`);
  const userIds: string[] = [];
  const userRows: Prisma.UserCreateManyInput[] = [];
  const studentRows: Prisma.StudentProfileCreateManyInput[] = [];
  const mentorRows: Prisma.MentorProfileCreateManyInput[] = [];
  const personaByUserId = new Map<string, Persona>();
  const mentorUserIds: string[] = [];
  const studentUserIds: string[] = [];
  let syntheticLoginCount = 0;

  for (const p of personas) {
    const realClerk = realAccountIndices.has(p.index) ? clerkMap.get(p.index) : undefined;
    // Fell out of the real-account subset, or the Clerk API call failed even after
    // retries: still a fully real DB user (posts, comments, everything works), just
    // not one anybody can log into.
    const clerk = realClerk ?? (() => {
      syntheticLoginCount += 1;
      return {
        clerkId: `synthetic_${randomUUID()}`,
        email: `${p.firstName.toLowerCase()}.${p.lastName.toLowerCase()}${p.index}@conitibi-synthetic-demo.com`
      };
    })();
    const id = randomUUID();
    userIds.push(id);
    personaByUserId.set(id, p);
    userRows.push({
      id, clerkId: clerk.clerkId, email: clerk.email, role: p.role,
      isActive: true, createdAt: p.joinedAt, updatedAt: p.joinedAt
    });

    if (p.role === "STUDENT") {
      studentUserIds.push(id);
      studentRows.push({
        id: randomUUID(), userId: id, fullName: p.fullName, country: p.country,
        gpa: new Prisma.Decimal((2.6 + rng() * 1.35).toFixed(2)),
        satScore: chance(rng, 0.6) ? 900 + Math.floor(rng() * 700) : null,
        actScore: chance(rng, 0.3) ? 18 + Math.floor(rng() * 14) : null,
        intendedMajor: p.major,
        targetUniversities: pickN(rng, UNIVERSITIES, 2 + Math.floor(rng() * 4)),
        bio: p.bio,
        achievements: pickN(rng, ACHIEVEMENT_POOL, Math.floor(rng() * 4)),
        isVisible: true,
        createdAt: p.joinedAt, updatedAt: p.joinedAt
      });
    } else {
      mentorUserIds.push(id);
      const verified = chance(rng, 0.85);
      mentorRows.push({
        id: randomUUID(), userId: id, fullName: p.fullName, country: p.country,
        university: pick(rng, UNIVERSITIES), major: p.major,
        graduationYear: 2020 + Math.floor(rng() * 6),
        acceptedUniversities: pickN(rng, UNIVERSITIES, 1 + Math.floor(rng() * 3)),
        scholarships: chance(rng, 0.2) ? pickN(rng, ["Merit Scholarship", "Need-based Grant", "Dean's Scholarship"], 1) : [],
        hourlyRateCents: 2000 + Math.floor(rng() * 13000),
        availableTimeSlots: [],
        verificationStatus: verified ? "APPROVED" : "PENDING",
        verificationBadge: verified,
        averageRating: new Prisma.Decimal(0),
        reviewCount: 0,
        bio: p.bio,
        createdAt: p.joinedAt, updatedAt: p.joinedAt
      });
    }
  }

  await insertBatched("Users", userRows, 2000, (c) => prisma.user.createMany({ data: c }));
  await insertBatched("StudentProfiles", studentRows, 2000, (c) => prisma.studentProfile.createMany({ data: c }));
  await insertBatched("MentorProfiles", mentorRows, 2000, (c) => prisma.mentorProfile.createMany({ data: c }));

  const approvedMentorUserIds = mentorRows.filter((m) => m.verificationStatus === "APPROVED").map((m) => m.userId as string);

  // 3. Channels ---------------------------------------------------------------------
  console.log(`[4/9] Creating channels...`);
  type ChannelRow = { id: string; name: string; slug: string; createdById: string; createdAt: Date; memberIds: string[] };
  const channelNames = new Set<string>();
  const channels: ChannelRow[] = [];
  const usedSlugs = new Set<string>();
  let attempts = 0;
  while (channels.length < 220 && attempts < 2000) {
    attempts++;
    const base = pick(rng, CHANNEL_TOPIC_BASE);
    const style = rng();
    let name: string;
    if (style < 0.4) name = base;
    else if (style < 0.7) name = `${base} ${pick(rng, CHANNEL_SUFFIXES)}`;
    else name = `${pick(rng, CHANNEL_UNIVERSITY_TAGS)} ${base}`;
    if (channelNames.has(name)) continue;
    channelNames.add(name);

    let slug = slugifyChannel(name);
    let n = 1;
    while (usedSlugs.has(slug)) { slug = slugifyChannel(name, n); n++; }
    usedSlugs.add(slug);

    const creatorId = pick(rng, [...mentorUserIds, ...studentUserIds]);
    const creatorPersona = personaByUserId.get(creatorId)!;
    const createdAt = dateBetween(START, new Date(Math.min(NOW.getTime(), creatorPersona.joinedAt.getTime() + 60 * 24 * 3600 * 1000)));

    const memberCount = Math.max(8, Math.floor(Math.pow(rng(), 2.2) * 1400));
    const memberPool = [...userIds].filter((id) => id !== creatorId);
    for (let i = memberPool.length - 1; i > 0 && memberPool.length - i < memberCount; i--) {
      const j = Math.floor(rng() * (i + 1));
      [memberPool[i], memberPool[j]] = [memberPool[j], memberPool[i]];
    }
    const memberIds = [creatorId, ...memberPool.slice(0, memberCount)];

    channels.push({ id: randomUUID(), name, slug, createdById: creatorId, createdAt, memberIds });
  }

  await insertBatched(
    "Channels", channels, 500,
    (c) => prisma.channel.createMany({ data: c.map((ch) => ({ id: ch.id, name: ch.name, slug: ch.slug, createdById: ch.createdById, createdAt: ch.createdAt, updatedAt: ch.createdAt })) })
  );

  const membershipRows: Prisma.ChannelMemberCreateManyInput[] = [];
  for (const ch of channels) {
    for (const uid of ch.memberIds) {
      const persona = personaByUserId.get(uid)!;
      membershipRows.push({
        id: randomUUID(), channelId: ch.id, userId: uid,
        createdAt: dateBetween(new Date(Math.max(ch.createdAt.getTime(), persona.joinedAt.getTime())), NOW)
      });
    }
  }
  await insertBatched("ChannelMembers", membershipRows, 3000, (c) => prisma.channelMember.createMany({ data: c, skipDuplicates: true }));

  // 4. Posts --------------------------------------------------------------------------
  console.log(`[5/9] Creating posts...`);
  type PostRow = { id: string; authorId: string; channelId: string | null; createdAt: Date };
  const posts: PostRow[] = [];
  const postCreateRows: Prisma.PostCreateManyInput[] = [];

  for (const uid of userIds) {
    const persona = personaByUserId.get(uid)!;
    const count = weightedPostCount(persona.tier);
    for (let i = 0; i < count; i++) {
      const { title, body } = buildPost(rng, persona.voice, persona.major);
      const createdAt = dateBetween(persona.joinedAt, NOW);
      const useChannel = chance(rng, 0.6) && channels.length > 0;
      const channel = useChannel ? pick(rng, channels) : null;
      const id = randomUUID();
      posts.push({ id, authorId: uid, channelId: channel?.id ?? null, createdAt });
      postCreateRows.push({
        id, authorId: uid, channelId: channel?.id ?? null, title, body,
        mediaUrls: [], upvotes: 0, shareCount: 0, createdAt, updatedAt: createdAt
      });
    }
  }
  await insertBatched("Posts", postCreateRows, 2000, (c) => prisma.post.createMany({ data: c }));
  console.log(`  Total posts: ${posts.length}`);

  // 5. Comments + threaded replies ------------------------------------------------------
  console.log(`[6/9] Creating comments + replies...`);
  const commentRows: Prisma.CommentCreateManyInput[] = [];
  const commentsByPost = new Map<string, { id: string; authorId: string; createdAt: Date }[]>();

  for (const post of posts) {
    const popularity = Math.pow(rng(), 2.5);
    const commentCount = Math.floor(popularity * 45);
    const postComments: { id: string; authorId: string; createdAt: Date }[] = [];
    for (let i = 0; i < commentCount; i++) {
      const commenterId = pick(rng, userIds);
      const commenterPersona = personaByUserId.get(commenterId)!;
      const isReply = postComments.length > 2 && chance(rng, 0.3);
      const parent = isReply ? pick(rng, postComments) : null;
      const createdAt = dateBetween(new Date(Math.max(post.createdAt.getTime(), commenterPersona.joinedAt.getTime())), NOW);
      const id = randomUUID();
      const body = buildComment(rng, commenterPersona.voice, isReply);
      commentRows.push({
        id, postId: post.id, authorId: commenterId, parentId: parent?.id ?? null,
        body, createdAt, updatedAt: createdAt
      });
      postComments.push({ id, authorId: commenterId, createdAt });
    }
    commentsByPost.set(post.id, postComments);
  }
  await insertBatched("Comments", commentRows, 2000, (c) => prisma.comment.createMany({ data: c }));
  console.log(`  Total comments: ${commentRows.length}`);

  // 6. Upvotes ----------------------------------------------------------------------------
  console.log(`[7/9] Creating upvotes...`);
  const upvoteRows: Prisma.PostUpvoteCreateManyInput[] = [];
  const postUpvoteCounts = new Map<string, number>();
  for (const post of posts) {
    const popularity = Math.pow(rng(), 2.2);
    const upvoterCount = Math.floor(popularity * 220);
    if (upvoterCount === 0) continue;
    const pool = [...userIds];
    for (let i = pool.length - 1; i > 0 && pool.length - i < upvoterCount; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const upvoters = pool.slice(0, upvoterCount);
    for (const uid of upvoters) {
      const persona = personaByUserId.get(uid)!;
      if (persona.joinedAt > NOW) continue;
      upvoteRows.push({
        id: randomUUID(), postId: post.id, userId: uid,
        createdAt: dateBetween(new Date(Math.max(post.createdAt.getTime(), persona.joinedAt.getTime())), NOW)
      });
    }
    postUpvoteCounts.set(post.id, upvoters.length);
  }
  await insertBatched("Upvotes", upvoteRows, 4000, (c) => prisma.postUpvote.createMany({ data: c, skipDuplicates: true }));

  console.log(`  Updating post upvote counters...`);
  for (const [postId, count] of postUpvoteCounts) {
    await prisma.post.update({ where: { id: postId }, data: { upvotes: count } }).catch(() => {});
  }

  // 7. Connections + messages ------------------------------------------------------------
  console.log(`[8/9] Creating connections + messages...`);
  const connectionRows: Prisma.ConnectionCreateManyInput[] = [];
  const acceptedConnections: { id: string; a: string; b: string; acceptedAt: Date }[] = [];
  const seenPairs = new Set<string>();

  for (const uid of studentUserIds) {
    const persona = personaByUserId.get(uid)!;
    const count = weightedConnectionCount(persona.tier);
    for (let i = 0; i < count; i++) {
      const otherId = pick(rng, studentUserIds);
      if (otherId === uid) continue;
      const pairKey = [uid, otherId].sort().join(":");
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const otherPersona = personaByUserId.get(otherId)!;
      const requestedAt = dateBetween(new Date(Math.max(persona.joinedAt.getTime(), otherPersona.joinedAt.getTime())), NOW);
      const roll = rng();
      const status: "PENDING" | "ACCEPTED" | "DECLINED" = roll < 0.65 ? "ACCEPTED" : roll < 0.85 ? "PENDING" : "DECLINED";
      const id = randomUUID();
      connectionRows.push({
        id, requesterId: uid, receiverId: otherId, status,
        createdAt: requestedAt, updatedAt: requestedAt
      });
      if (status === "ACCEPTED") {
        acceptedConnections.push({ id, a: uid, b: otherId, acceptedAt: dateBetween(requestedAt, NOW) });
      }
    }
  }
  await insertBatched("Connections", connectionRows, 3000, (c) => prisma.connection.createMany({ data: c, skipDuplicates: true }));
  console.log(`  Total connections: ${connectionRows.length} (${acceptedConnections.length} accepted)`);

  const messageRows: Prisma.MessageCreateManyInput[] = [];
  for (const conn of acceptedConnections) {
    if (!chance(rng, 0.4)) continue;
    const msgCount = 1 + Math.floor(rng() * 9);
    const personaA = personaByUserId.get(conn.a)!;
    const personaB = personaByUserId.get(conn.b)!;
    let last = conn.acceptedAt;
    for (let i = 0; i < msgCount; i++) {
      const sender = chance(rng, 0.5) ? conn.a : conn.b;
      const senderPersona = sender === conn.a ? personaA : personaB;
      const receiver = sender === conn.a ? conn.b : conn.a;
      const createdAt = dateBetween(last, NOW);
      last = createdAt;
      messageRows.push({
        id: randomUUID(), senderId: sender, receiverId: receiver, body: buildDm(rng, senderPersona.voice),
        messageType: "TEXT", connectionId: conn.id, createdAt
      });
    }
  }
  await insertBatched("Messages", messageRows, 3000, (c) => prisma.message.createMany({ data: c }));

  // 8. Bookings + reviews -----------------------------------------------------------------
  console.log(`[9/9] Creating bookings + reviews...`);
  const bookingRows: Prisma.BookingCreateManyInput[] = [];
  const bookingMeta: { id: string; mentorId: string; studentId: string; status: string; completedAt: Date | null }[] = [];
  const targetBookings = Math.min(8000, approvedMentorUserIds.length * 15);

  for (let i = 0; i < targetBookings; i++) {
    if (approvedMentorUserIds.length === 0) break;
    const mentorId = pick(rng, approvedMentorUserIds);
    const studentId = pick(rng, studentUserIds);
    const mentorPersona = personaByUserId.get(mentorId)!;
    const studentPersona = personaByUserId.get(studentId)!;
    const mentorRow = mentorRows.find((m) => m.userId === mentorId);
    const rateCents = (mentorRow?.hourlyRateCents as number) ?? 5000;
    const duration = chance(rng, 0.5) ? 30 : 60;
    const totalAmountCents = duration === 30 ? Math.round(rateCents / 2) : rateCents;
    const platformFeeCents = Math.round(totalAmountCents * 0.15);
    const mentorPayoutCents = totalAmountCents - platformFeeCents;

    const startTime = dateBetween(new Date(Math.max(mentorPersona.joinedAt.getTime(), studentPersona.joinedAt.getTime())), NOW);
    const endTime = new Date(startTime.getTime() + duration * 60_000);
    const roll = rng();
    const isPast = startTime < NOW;
    const status: "UPCOMING" | "COMPLETED" | "CANCELED" = !isPast ? "UPCOMING" : roll < 0.78 ? "COMPLETED" : roll < 0.9 ? "CANCELED" : "UPCOMING";
    const id = randomUUID();
    const completedAt = status === "COMPLETED" ? new Date(endTime.getTime() + 3600_000) : null;
    const canceledAt = status === "CANCELED" ? new Date(startTime.getTime() - 3600_000) : null;

    bookingRows.push({
      id, studentId, mentorId, durationMinutes: duration, startTime, endTime,
      totalAmountCents, platformFeeCents, mentorPayoutCents,
      stripeSessionId: `cs_synthetic_${randomUUID()}`,
      status, completedAt, canceledAt, createdAt: startTime, updatedAt: startTime
    });
    bookingMeta.push({ id, mentorId, studentId, status, completedAt });
  }
  await insertBatched("Bookings", bookingRows, 2000, (c) => prisma.booking.createMany({ data: c, skipDuplicates: true }));

  const transactionRows: Prisma.TransactionCreateManyInput[] = bookingRows
    .filter((b) => b.status === "COMPLETED" || b.status === "UPCOMING")
    .map((b) => ({
      id: randomUUID(), bookingId: b.id as string, userId: b.studentId as string,
      stripePaymentIntentId: `pi_synthetic_${randomUUID()}`,
      grossAmountCents: b.totalAmountCents as number, platformFeeCents: b.platformFeeCents as number,
      netAmountCents: b.mentorPayoutCents as number, createdAt: b.createdAt as Date
    }));
  await insertBatched("Transactions", transactionRows, 2000, (c) => prisma.transaction.createMany({ data: c, skipDuplicates: true }));

  const reviewRows: Prisma.ReviewCreateManyInput[] = [];
  const mentorRatingAgg = new Map<string, { sum: number; count: number }>();
  for (const b of bookingMeta) {
    if (b.status !== "COMPLETED" || !chance(rng, 0.65)) continue;
    const rating = rng() < 0.75 ? 5 : rng() < 0.7 ? 4 : 3;
    reviewRows.push({
      id: randomUUID(), bookingId: b.id, reviewerId: b.studentId, mentorId: b.mentorId,
      rating, comment: buildReview(rng, rating),
      createdAt: b.completedAt ?? NOW, updatedAt: b.completedAt ?? NOW
    });
    const agg = mentorRatingAgg.get(b.mentorId) ?? { sum: 0, count: 0 };
    agg.sum += rating; agg.count += 1;
    mentorRatingAgg.set(b.mentorId, agg);
  }
  await insertBatched("Reviews", reviewRows, 2000, (c) => prisma.review.createMany({ data: c, skipDuplicates: true }));

  console.log(`  Updating mentor rating aggregates...`);
  for (const [mentorUserId, agg] of mentorRatingAgg) {
    await prisma.mentorProfile.update({
      where: { userId: mentorUserId },
      data: { averageRating: new Prisma.Decimal((agg.sum / agg.count).toFixed(2)), reviewCount: agg.count }
    }).catch(() => {});
  }

  // 9. Recent notifications (last ~60 days of activity only, kept realistic) --------------
  console.log(`  Creating recent notifications...`);
  const notifCutoff = new Date(NOW.getTime() - 60 * 24 * 3600 * 1000);
  const notifRows: Prisma.NotificationCreateManyInput[] = [];
  for (const conn of connectionRows) {
    if (conn.status === "ACCEPTED" && (conn.updatedAt as Date) > notifCutoff) {
      notifRows.push({
        id: randomUUID(), recipientId: conn.requesterId as string, actorId: conn.receiverId as string,
        type: "CONNECTION_ACCEPTED", title: "Connection request accepted", linkUrl: "/networking",
        createdAt: conn.updatedAt as Date, readAt: chance(rng, 0.5) ? (conn.updatedAt as Date) : null
      });
    }
  }
  for (const b of bookingMeta) {
    if (b.status === "COMPLETED" && b.completedAt && b.completedAt > notifCutoff) {
      notifRows.push({
        id: randomUUID(), recipientId: b.studentId, actorId: b.mentorId,
        type: "BOOKING_COMPLETED", title: "Session marked completed", linkUrl: "/booking",
        createdAt: b.completedAt, readAt: chance(rng, 0.5) ? b.completedAt : null
      });
      notifRows.push({
        id: randomUUID(), recipientId: b.mentorId, actorId: b.studentId,
        type: "BOOKING_COMPLETED", title: "Session marked completed", linkUrl: "/booking",
        createdAt: b.completedAt, readAt: chance(rng, 0.5) ? b.completedAt : null
      });
    }
  }
  await insertBatched("Notifications", notifRows, 3000, (c) => prisma.notification.createMany({ data: c }));

  // Write a reference list of the real, loggable accounts.
  const loginListPath = path.join(process.cwd(), "scripts", "seed-community", "real-accounts.csv");
  const loginLines = ["email,fullName,role,tier"];
  for (const p of realAccountPersonas) {
    const clerk = clerkMap.get(p.index);
    if (!clerk) continue;
    loginLines.push(`${clerk.email},${p.fullName},${p.role},${p.tier}`);
  }
  writeFileSync(loginListPath, loginLines.join("\n"));

  console.log(`\n=== DONE ===`);
  console.log(`Users: ${userRows.length} (${studentRows.length} students, ${mentorRows.length} mentors)`);
  console.log(`  Real loggable accounts: ${clerkMap.size} | DB-only (no login): ${syntheticLoginCount}`);
  console.log(`Channels: ${channels.length}, Memberships: ${membershipRows.length}`);
  console.log(`Posts: ${postCreateRows.length}, Comments: ${commentRows.length}, Upvotes: ${upvoteRows.length}`);
  console.log(`Connections: ${connectionRows.length}, Messages: ${messageRows.length}`);
  console.log(`Bookings: ${bookingRows.length}, Reviews: ${reviewRows.length}, Notifications: ${notifRows.length}`);
  console.log(`\nReal-account list: ${loginListPath}`);
  console.log("Account passwords use SEED_ACCOUNT_PASSWORD from the environment.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
