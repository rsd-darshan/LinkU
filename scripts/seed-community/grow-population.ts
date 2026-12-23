/**
 * Grows the existing community: more users (joining existing channels, same persona/profile
 * shape as the original seed) and more posts (both from the new users and layered onto the
 * existing population), with imageUrl/profileSlug set inline instead of a separate backfill.
 */
import { randomUUID } from "node:crypto";
import { PrismaClient, Prisma } from "@prisma/client";
import {
  FIRST_NAMES, LAST_NAMES, COUNTRIES, MAJORS, UNIVERSITIES,
  VOICE_ARCHETYPES, ACHIEVEMENT_POOL, type VoiceArchetype
} from "./data";
import { makeRng, pick, pickN, chance, buildPost, buildQuestionPost, buildHotTakePost, buildComment } from "./content";

const NEW_USER_COUNT = Number(process.env.SEED_GROW_USER_COUNT || 12000);
const EXTRA_STANDALONE_POSTS = Number(process.env.SEED_GROW_EXTRA_POSTS || 4000);
const SEED = Number(process.env.SEED_RNG || 9001);

const prisma = new PrismaClient();
const rng = makeRng(SEED);
const NOW = new Date();
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const START = new Date(NOW.getTime() - YEAR_MS);
const DICEBEAR_STYLE = "notionists";

function dicebearUrl(seed: string): string {
  return `https://api.dicebear.com/9.x/${DICEBEAR_STYLE}/svg?seed=${encodeURIComponent(seed)}`;
}
function slugifyBase(input: string): string {
  const cleaned = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
  return cleaned.slice(0, 30) || "user";
}
function growthDate(): Date {
  const t = Math.pow(rng(), 0.4); // skew heavily toward "recent" — this is ongoing growth, not backdated history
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
function weightedPostCount(tier: ActivityTier): number {
  switch (tier) {
    case "power": return 3 + Math.floor(rng() * 20);
    case "regular": return Math.floor(rng() * 5);
    case "occasional": return chance(rng, 0.3) ? 1 : 0;
    case "lurker": return chance(rng, 0.05) ? 1 : 0;
  }
}

type Persona = {
  id: string; firstName: string; lastName: string; fullName: string;
  role: "STUDENT" | "MENTOR"; country: string; major: string;
  voice: VoiceArchetype; tier: ActivityTier; joinedAt: Date; bio: string;
};

async function insertBatched<T>(label: string, rows: T[], size: number, fn: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) {
    await fn(rows.slice(i, i + size));
    process.stdout.write(`  ${label}: ${Math.min(i + size, rows.length)}/${rows.length}\r`);
  }
  process.stdout.write(`  ${label}: ${rows.length}/${rows.length} done\n`);
}

async function main() {
  console.log(`=== Growing population: +${NEW_USER_COUNT} users, +${EXTRA_STANDALONE_POSTS} extra posts on existing users ===`);

  // 1. New personas + users -------------------------------------------------------
  console.log("[1/6] Generating personas + users...");
  const usedSlugs = new Set<string>((await prisma.user.findMany({ where: { profileSlug: { not: null } }, select: { profileSlug: true } })).map((u) => u.profileSlug as string));

  const personas: Persona[] = [];
  const userRows: Prisma.UserCreateManyInput[] = [];
  const studentRows: Prisma.StudentProfileCreateManyInput[] = [];
  const mentorRows: Prisma.MentorProfileCreateManyInput[] = [];
  const studentUserIds: string[] = [];
  const mentorUserIds: string[] = [];

  for (let i = 0; i < NEW_USER_COUNT; i++) {
    const firstName = pick(rng, FIRST_NAMES);
    const lastName = pick(rng, LAST_NAMES);
    const fullName = `${firstName} ${lastName}`;
    const role: Persona["role"] = rng() < 0.1 ? "MENTOR" : "STUDENT";
    const major = pick(rng, MAJORS);
    const country = pick(rng, COUNTRIES);
    const voice = pick(rng, VOICE_ARCHETYPES);
    const tier = pickTier();
    const joinedAt = growthDate();
    const bio = `${major} ${role === "MENTOR" ? "grad" : "student"} from ${country}. ${pick(rng, ["Always down to talk shop.", "DM me anytime.", "Here to learn and help where I can.", "Trying to figure it all out like everyone else.", "Happy to compare notes."])}`;

    const id = randomUUID();
    let slug = `${slugifyBase(fullName)}-${100 + Math.floor(rng() * 900)}`;
    while (usedSlugs.has(slug)) slug = `${slugifyBase(fullName)}-${1000 + Math.floor(rng() * 9000)}`;
    usedSlugs.add(slug);

    const persona: Persona = { id, firstName, lastName, fullName, role, country, major, voice, tier, joinedAt, bio };
    personas.push(persona);

    userRows.push({
      id, clerkId: `synthetic_${randomUUID()}`,
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}.${id.slice(0, 6)}@conitibi-synthetic-demo.com`,
      role, isActive: true, imageUrl: dicebearUrl(id), profileSlug: slug,
      createdAt: joinedAt, updatedAt: joinedAt
    });

    if (role === "STUDENT") {
      studentUserIds.push(id);
      studentRows.push({
        id: randomUUID(), userId: id, fullName, country,
        gpa: new Prisma.Decimal((2.6 + rng() * 1.35).toFixed(2)),
        satScore: chance(rng, 0.6) ? 900 + Math.floor(rng() * 700) : null,
        actScore: chance(rng, 0.3) ? 18 + Math.floor(rng() * 14) : null,
        intendedMajor: major,
        targetUniversities: pickN(rng, UNIVERSITIES, 2 + Math.floor(rng() * 4)),
        bio, achievements: pickN(rng, ACHIEVEMENT_POOL, Math.floor(rng() * 4)),
        isVisible: true, createdAt: joinedAt, updatedAt: joinedAt
      });
    } else {
      mentorUserIds.push(id);
      const verified = chance(rng, 0.85);
      mentorRows.push({
        id: randomUUID(), userId: id, fullName, country,
        university: pick(rng, UNIVERSITIES), major,
        graduationYear: 2020 + Math.floor(rng() * 6),
        acceptedUniversities: pickN(rng, UNIVERSITIES, 1 + Math.floor(rng() * 3)),
        scholarships: chance(rng, 0.2) ? pickN(rng, ["Merit Scholarship", "Need-based Grant", "Dean's Scholarship"], 1) : [],
        hourlyRateCents: 2000 + Math.floor(rng() * 13000),
        availableTimeSlots: [],
        verificationStatus: verified ? "APPROVED" : "PENDING",
        verificationBadge: verified,
        averageRating: new Prisma.Decimal(0), reviewCount: 0,
        bio, createdAt: joinedAt, updatedAt: joinedAt
      });
    }
  }

  await insertBatched("Users", userRows, 2000, (c) => prisma.user.createMany({ data: c }));
  await insertBatched("StudentProfiles", studentRows, 2000, (c) => prisma.studentProfile.createMany({ data: c }));
  await insertBatched("MentorProfiles", mentorRows, 2000, (c) => prisma.mentorProfile.createMany({ data: c }));

  const personaById = new Map(personas.map((p) => [p.id, p]));

  // 2. Join new users into existing channels ---------------------------------------
  console.log("[2/6] Joining new users into existing channels...");
  const channels = await prisma.channel.findMany({ select: { id: true, createdAt: true } });
  const membershipRows: Prisma.ChannelMemberCreateManyInput[] = [];
  for (const persona of personas) {
    const joinCount = 1 + Math.floor(Math.pow(rng(), 1.5) * 6);
    const picked = pickN(rng, channels, Math.min(joinCount, channels.length));
    for (const ch of picked) {
      membershipRows.push({
        id: randomUUID(), channelId: ch.id, userId: persona.id,
        createdAt: dateBetween(new Date(Math.max(ch.createdAt.getTime(), persona.joinedAt.getTime())), NOW)
      });
    }
  }
  await insertBatched("ChannelMembers", membershipRows, 3000, (c) => prisma.channelMember.createMany({ data: c, skipDuplicates: true }));

  const channelsByUser = new Map<string, string[]>();
  for (const m of membershipRows) {
    const uid = m.userId as string;
    if (!channelsByUser.has(uid)) channelsByUser.set(uid, []);
    channelsByUser.get(uid)!.push(m.channelId as string);
  }

  // 3. Posts from new users ---------------------------------------------------------
  console.log("[3/6] Creating posts from new users...");
  type PostRow = { id: string; authorId: string; createdAt: Date };
  const newPosts: PostRow[] = [];
  const postCreateRows: Prisma.PostCreateManyInput[] = [];

  function rollPost(rng2: () => number, voice: VoiceArchetype, major: string): { title: string; body: string } {
    const r = rng2();
    if (r < 0.15) return buildQuestionPost(rng2, voice, major);
    if (r < 0.22) return buildHotTakePost(rng2, voice);
    return buildPost(rng2, voice, major);
  }

  for (const persona of personas) {
    const count = weightedPostCount(persona.tier);
    const memberChannels = channelsByUser.get(persona.id) ?? [];
    for (let i = 0; i < count; i++) {
      const { title, body } = rollPost(rng, persona.voice, persona.major);
      const createdAt = dateBetween(persona.joinedAt, NOW);
      const channelId = memberChannels.length > 0 && chance(rng, 0.7) ? pick(rng, memberChannels) : null;
      const id = randomUUID();
      newPosts.push({ id, authorId: persona.id, createdAt });
      postCreateRows.push({ id, authorId: persona.id, channelId, title, body, mediaUrls: [], upvotes: 0, shareCount: 0, createdAt, updatedAt: createdAt });
    }
  }

  // 4. Extra standalone posts layered onto the EXISTING population (not just new users) --
  console.log("[4/6] Creating extra posts from the existing population...");
  const existingUsers = await prisma.user.findMany({
    select: {
      id: true, createdAt: true,
      studentProfile: { select: { intendedMajor: true } },
      mentorProfile: { select: { major: true } }
    },
    take: 20000
  });
  const existingMemberships = await prisma.channelMember.findMany({ select: { userId: true, channelId: true }, take: 200000 });
  const existingChannelsByUser = new Map<string, string[]>();
  for (const m of existingMemberships) {
    if (!existingChannelsByUser.has(m.userId)) existingChannelsByUser.set(m.userId, []);
    existingChannelsByUser.get(m.userId)!.push(m.channelId);
  }

  for (let i = 0; i < EXTRA_STANDALONE_POSTS; i++) {
    const user = pick(rng, existingUsers);
    const major = user.studentProfile?.intendedMajor ?? user.mentorProfile?.major ?? pick(rng, MAJORS);
    const voice = pick(rng, VOICE_ARCHETYPES);
    const { title, body } = rollPost(rng, voice, major);
    const createdAt = dateBetween(new Date(Math.max(user.createdAt.getTime(), NOW.getTime() - 30 * 24 * 3600 * 1000)), NOW);
    const memberChannels = existingChannelsByUser.get(user.id) ?? [];
    const channelId = memberChannels.length > 0 && chance(rng, 0.7) ? pick(rng, memberChannels) : null;
    const id = randomUUID();
    newPosts.push({ id, authorId: user.id, createdAt });
    postCreateRows.push({ id, authorId: user.id, channelId, title, body, mediaUrls: [], upvotes: 0, shareCount: 0, createdAt, updatedAt: createdAt });
  }

  await insertBatched("Posts", postCreateRows, 2000, (c) => prisma.post.createMany({ data: c }));
  console.log(`  Total new posts: ${newPosts.length}`);

  // 5. Comments on the new posts (mixing new + existing commenters) -----------------------
  console.log("[5/6] Creating comments...");
  const allUserIdsForComments = [...personas.map((p) => p.id), ...existingUsers.map((u) => u.id)];
  function voiceFor(userId: string): VoiceArchetype {
    const persona = personaById.get(userId);
    if (persona) return persona.voice;
    let h = 0;
    for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) | 0;
    return VOICE_ARCHETYPES[Math.abs(h) % VOICE_ARCHETYPES.length];
  }

  const commentRows: Prisma.CommentCreateManyInput[] = [];
  for (const post of newPosts) {
    const popularity = Math.pow(rng(), 2.5);
    const commentCount = Math.floor(popularity * 35);
    const postComments: { id: string }[] = [];
    for (let i = 0; i < commentCount; i++) {
      const commenterId = pick(rng, allUserIdsForComments);
      const isReply = postComments.length > 2 && chance(rng, 0.3);
      const parent = isReply ? pick(rng, postComments) : null;
      const createdAt = dateBetween(post.createdAt, NOW);
      const id = randomUUID();
      commentRows.push({ id, postId: post.id, authorId: commenterId, parentId: parent?.id ?? null, body: buildComment(rng, voiceFor(commenterId), isReply), createdAt, updatedAt: createdAt });
      postComments.push({ id });
    }
  }
  await insertBatched("Comments", commentRows, 2000, (c) => prisma.comment.createMany({ data: c }));

  // 6. Upvotes ------------------------------------------------------------------------------
  console.log("[6/6] Creating upvotes...");
  const upvoteRows: Prisma.PostUpvoteCreateManyInput[] = [];
  const postUpvoteCounts = new Map<string, number>();
  for (const post of newPosts) {
    const popularity = Math.pow(rng(), 2.2);
    const upvoterCount = Math.floor(popularity * 180);
    if (upvoterCount === 0) continue;
    const upvoters = pickN(rng, allUserIdsForComments, upvoterCount);
    for (const uid of upvoters) {
      upvoteRows.push({ id: randomUUID(), postId: post.id, userId: uid, createdAt: dateBetween(post.createdAt, NOW) });
    }
    postUpvoteCounts.set(post.id, upvoters.length);
  }
  await insertBatched("Upvotes", upvoteRows, 4000, (c) => prisma.postUpvote.createMany({ data: c, skipDuplicates: true }));

  console.log("  Updating post upvote counters...");
  for (const [postId, count] of postUpvoteCounts) {
    await prisma.post.update({ where: { id: postId }, data: { upvotes: count } }).catch(() => {});
  }

  console.log("\n=== DONE ===");
  console.log(`New users: ${userRows.length} (${studentRows.length} students, ${mentorRows.length} mentors)`);
  console.log(`New channel memberships: ${membershipRows.length}`);
  console.log(`New posts: ${postCreateRows.length}, comments: ${commentRows.length}, upvotes: ${upvoteRows.length}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
