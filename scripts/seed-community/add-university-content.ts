import { randomUUID } from "node:crypto";
import { PrismaClient, Prisma } from "@prisma/client";
import { UNIVERSITIES, VOICE_ARCHETYPES } from "./data";
import {
  makeRng, pick, pickN, chance, buildAlumniPost, buildApplicantPost,
  buildAlumniReply, buildApplicantReply, buildComment, slugifyChannel
} from "./content";

const SEED = Number(process.env.SEED_RNG || 43);
const prisma = new PrismaClient();
const rng = makeRng(SEED);

const NOW = new Date();

function randomRecentDate(daysBack: number): Date {
  return new Date(NOW.getTime() - rng() * daysBack * 24 * 3600 * 1000);
}

async function insertBatched<T>(label: string, rows: T[], size: number, fn: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size);
    await fn(chunk);
  }
  console.log(`  ${label}: ${rows.length} done`);
}

async function main() {
  console.log("=== Adding university channels + alumni/applicant content ===");

  // 1. Pull real alumni (mentors) and applicants (students) from the existing dataset.
  const mentors = await prisma.mentorProfile.findMany({
    select: { userId: true, university: true, major: true, fullName: true }
  });
  const students = await prisma.studentProfile.findMany({
    select: { userId: true, targetUniversities: true, intendedMajor: true, fullName: true }
  });
  const allUserIds = await prisma.user.findMany({ select: { id: true }, take: 25000 });
  const allUserIdList = allUserIds.map((u) => u.id);

  const mentorsByUni = new Map<string, { userId: string; major: string; fullName: string }[]>();
  for (const m of mentors) {
    if (!m.university) continue;
    const list = mentorsByUni.get(m.university) ?? [];
    list.push({ userId: m.userId, major: m.major, fullName: m.fullName });
    mentorsByUni.set(m.university, list);
  }
  const studentsByUni = new Map<string, { userId: string; major: string; fullName: string }[]>();
  for (const s of students) {
    for (const uni of s.targetUniversities) {
      const list = studentsByUni.get(uni) ?? [];
      list.push({ userId: s.userId, major: s.intendedMajor, fullName: s.fullName });
      studentsByUni.set(uni, list);
    }
  }

  console.log(`Found alumni for ${mentorsByUni.size} universities, applicants for ${studentsByUni.size} universities.`);

  // 2. Create one channel per university (skip if it already exists).
  const existingSlugs = new Set((await prisma.channel.findMany({ select: { slug: true } })).map((c) => c.slug));
  const channelRows: Prisma.ChannelCreateManyInput[] = [];
  const uniChannels: { id: string; university: string }[] = [];

  for (const uni of UNIVERSITIES) {
    let slug = slugifyChannel(uni);
    let n = 1;
    while (existingSlugs.has(slug)) { slug = slugifyChannel(uni, n); n++; }
    existingSlugs.add(slug);

    const alumniPool = mentorsByUni.get(uni) ?? [];
    const applicantPool = studentsByUni.get(uni) ?? [];
    if (alumniPool.length === 0 && applicantPool.length === 0) continue; // nobody to populate it with

    const creatorId = alumniPool[0]?.userId ?? applicantPool[0]?.userId ?? pick(rng, allUserIdList);
    const createdAt = randomRecentDate(360);
    const id = randomUUID();
    channelRows.push({
      id, name: uni, slug, createdById: creatorId, universityName: uni,
      description: `Community for alumni, current applicants, and anyone interested in ${uni}.`,
      createdAt, updatedAt: createdAt
    });
    uniChannels.push({ id, university: uni });
  }
  await insertBatched("University channels", channelRows, 200, (c) => prisma.channel.createMany({ data: c }));

  // 3. Members: all alumni + all applicants (capped) + a light sprinkle of general members.
  const membershipRows: Prisma.ChannelMemberCreateManyInput[] = [];
  for (const ch of uniChannels) {
    const alumniPool = mentorsByUni.get(ch.university) ?? [];
    const applicantPool = studentsByUni.get(ch.university) ?? [];
    const applicantSample = pickN(rng, applicantPool, Math.min(applicantPool.length, 350));
    const generalSample = pickN(rng, allUserIdList, 30);

    const memberIds = new Set<string>();
    for (const a of alumniPool) memberIds.add(a.userId);
    for (const a of applicantSample) memberIds.add(a.userId);
    for (const id of generalSample) memberIds.add(id);

    for (const uid of memberIds) {
      membershipRows.push({ id: randomUUID(), channelId: ch.id, userId: uid, createdAt: randomRecentDate(350) });
    }
  }
  await insertBatched("University channel memberships", membershipRows, 3000, (c) => prisma.channelMember.createMany({ data: c, skipDuplicates: true }));

  // 4. Posts: alumni-voice from mentors, applicant-voice from students. Threaded comments mix both.
  const postRows: Prisma.PostCreateManyInput[] = [];
  const commentRows: Prisma.CommentCreateManyInput[] = [];
  type NewPost = { id: string; createdAt: Date; university: string };
  const newPosts: NewPost[] = [];

  for (const ch of uniChannels) {
    const alumniPool = mentorsByUni.get(ch.university) ?? [];
    const applicantPool = studentsByUni.get(ch.university) ?? [];

    const alumniPosters = pickN(rng, alumniPool, Math.min(alumniPool.length, 5 + Math.floor(rng() * 25)));
    for (const alum of alumniPosters) {
      const voice = pick(rng, VOICE_ARCHETYPES);
      const { title, body } = buildAlumniPost(rng, voice, ch.university, alum.major);
      const createdAt = randomRecentDate(360);
      const id = randomUUID();
      postRows.push({
        id, authorId: alum.userId, channelId: ch.id, title, body,
        mediaUrls: [], upvotes: 0, shareCount: 0, createdAt, updatedAt: createdAt
      });
      newPosts.push({ id, createdAt, university: ch.university });
    }

    const applicantPosters = pickN(rng, applicantPool, Math.min(applicantPool.length, 8 + Math.floor(rng() * 40)));
    for (const applicant of applicantPosters) {
      const voice = pick(rng, VOICE_ARCHETYPES);
      const { title, body } = buildApplicantPost(rng, voice, ch.university);
      const createdAt = randomRecentDate(300);
      const id = randomUUID();
      postRows.push({
        id, authorId: applicant.userId, channelId: ch.id, title, body,
        mediaUrls: [], upvotes: 0, shareCount: 0, createdAt, updatedAt: createdAt
      });
      newPosts.push({ id, createdAt, university: ch.university });
    }
  }
  await insertBatched("University posts", postRows, 2000, (c) => prisma.post.createMany({ data: c }));
  console.log(`  Alumni + applicant posts: ${postRows.length}`);

  // 5. Comment threads mixing alumni answers and applicant commiseration.
  const upvoteRows: Prisma.PostUpvoteCreateManyInput[] = [];
  const postUpvoteCounts = new Map<string, number>();
  const postShareCounts = new Map<string, number>();

  for (const post of newPosts) {
    const alumniPool = mentorsByUni.get(post.university) ?? [];
    const applicantPool = studentsByUni.get(post.university) ?? [];
    const commenterPool = [...alumniPool.map((a) => ({ ...a, isAlumni: true })), ...applicantPool.map((a) => ({ ...a, isAlumni: false }))];
    if (commenterPool.length === 0) continue;

    const popularity = Math.pow(rng(), 2.3);
    const commentCount = Math.floor(popularity * 30);
    const threadRoots: { id: string }[] = [];
    for (let i = 0; i < commentCount; i++) {
      const commenter = pick(rng, commenterPool);
      const voice = pick(rng, VOICE_ARCHETYPES);
      const isReply = threadRoots.length > 1 && chance(rng, 0.3);
      const body = commenter.isAlumni
        ? (chance(rng, 0.6) ? buildAlumniReply(rng, voice) : buildComment(rng, voice, isReply))
        : (chance(rng, 0.5) ? buildApplicantReply(rng, voice) : buildComment(rng, voice, isReply));
      const createdAt = randomRecentDate(280);
      const id = randomUUID();
      commentRows.push({
        id, postId: post.id, authorId: commenter.userId,
        parentId: isReply ? pick(rng, threadRoots).id : null,
        body, createdAt, updatedAt: createdAt
      });
      threadRoots.push({ id });
    }

    // Upvotes, weighted by popularity, sampled from the relevant alumni+applicant+general pool.
    const upvoterPool = [...new Set([...commenterPool.map((c) => c.userId), ...pickN(rng, allUserIdList, 60)])];
    const upvoterCount = Math.floor(popularity * Math.min(180, upvoterPool.length));
    const upvoters = pickN(rng, upvoterPool, upvoterCount);
    for (const uid of upvoters) {
      upvoteRows.push({ id: randomUUID(), postId: post.id, userId: uid, createdAt: randomRecentDate(280) });
    }
    postUpvoteCounts.set(post.id, upvoters.length);
    postShareCounts.set(post.id, Math.floor(Math.pow(rng(), 3) * 40));
  }
  await insertBatched("University post comments", commentRows, 2000, (c) => prisma.comment.createMany({ data: c }));
  await insertBatched("University post upvotes", upvoteRows, 4000, (c) => prisma.postUpvote.createMany({ data: c, skipDuplicates: true }));

  console.log("  Updating new-post upvote/share counters...");
  for (const [postId, count] of postUpvoteCounts) {
    await prisma.post.update({
      where: { id: postId },
      data: { upvotes: count, shareCount: postShareCounts.get(postId) ?? 0 }
    }).catch(() => {});
  }

  // 6. Backfill share counts on every pre-existing post (they were all 0 before).
  console.log("  Backfilling share counts on existing posts...");
  const existingPosts = await prisma.post.findMany({
    where: { id: { notIn: newPosts.map((p) => p.id) } },
    select: { id: true, upvotes: true }
  });
  let shareUpdates = 0;
  for (const post of existingPosts) {
    // Posts that already did well on upvotes are more likely to have been shared too.
    const base = Math.pow(rng(), 3.2) * 25;
    const engagementBoost = Math.min(20, post.upvotes / 15);
    const shareCount = Math.round(base + (chance(rng, 0.5) ? engagementBoost : 0));
    if (shareCount === 0) continue;
    await prisma.post.update({ where: { id: post.id }, data: { shareCount } }).catch(() => {});
    shareUpdates++;
    if (shareUpdates % 2000 === 0) console.log(`    share backfill: ${shareUpdates}/${existingPosts.length}`);
  }
  console.log(`  Share counts backfilled on ${shareUpdates}/${existingPosts.length} existing posts.`);

  console.log("\n=== DONE ===");
  console.log(`University channels: ${channelRows.length}`);
  console.log(`Memberships: ${membershipRows.length}`);
  console.log(`Posts (alumni + applicant): ${postRows.length}`);
  console.log(`Comments/replies: ${commentRows.length}`);
  console.log(`Upvotes: ${upvoteRows.length}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
