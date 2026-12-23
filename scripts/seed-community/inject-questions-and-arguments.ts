/**
 * Adds texture the original seed was missing: genuine question posts that draw real answers
 * (including from personas tagged as currently-enrolled students), and hot-take posts that
 * spark real arguments — brutal, blunt, dismissive back-and-forth, but never slurs or
 * harassment targeting protected characteristics. That line is intentional, not a compromise.
 */
import { randomUUID } from "node:crypto";
import { PrismaClient, Prisma } from "@prisma/client";
import { VOICE_ARCHETYPES, type VoiceArchetype } from "./data";
import {
  makeRng, pick, pickN, chance,
  buildQuestionPost, buildCurrentStudentReply, buildHotTakePost, buildComment, buildArgumentThread
} from "./content";

const SEED = Number(process.env.SEED_RNG || 4242);
const prisma = new PrismaClient();
const rng = makeRng(SEED);
const NOW = new Date();

function hashToIndex(id: string, mod: number): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % mod;
}
function voiceForUser(userId: string): VoiceArchetype {
  return VOICE_ARCHETYPES[hashToIndex(userId, VOICE_ARCHETYPES.length)];
}
function randomBetween(start: Date, end: Date): Date {
  return new Date(start.getTime() + rng() * (end.getTime() - start.getTime()));
}

async function insertBatched<T>(label: string, rows: T[], size: number, fn: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
  console.log(`  ${label}: ${rows.length} done`);
}

async function main() {
  console.log("=== Injecting question posts + hot-take/argument posts ===");

  const channels = await prisma.channel.findMany({ select: { id: true, universityName: true } });
  console.log(`${channels.length} channels.`);

  const memberships = await prisma.channelMember.findMany({ select: { channelId: true, userId: true } });
  const membersByChannel = new Map<string, string[]>();
  for (const m of memberships) {
    if (!membersByChannel.has(m.channelId)) membersByChannel.set(m.channelId, []);
    membersByChannel.get(m.channelId)!.push(m.userId);
  }

  const generalUserPool = (await prisma.user.findMany({ select: { id: true }, take: 8000 })).map((u) => u.id);

  const currentStudents = await prisma.mentorProfile.findMany({
    where: { graduationYear: { gte: 2026 } },
    select: { userId: true, university: true }
  });
  const currentStudentsByUni = new Map<string, string[]>();
  const currentStudentsAll = currentStudents.map((s) => s.userId);
  for (const s of currentStudents) {
    if (!currentStudentsByUni.has(s.university)) currentStudentsByUni.set(s.university, []);
    currentStudentsByUni.get(s.university)!.push(s.userId);
  }

  const studentMajors = new Map<string, string>();
  const studentProfiles = await prisma.studentProfile.findMany({ select: { userId: true, intendedMajor: true } });
  for (const sp of studentProfiles) studentMajors.set(sp.userId, sp.intendedMajor);

  function poolForChannel(channelId: string): string[] {
    const members = membersByChannel.get(channelId) ?? [];
    return members.length >= 5 ? members : generalUserPool;
  }
  function currentStudentPoolFor(uni: string | null): string[] {
    if (uni && currentStudentsByUni.has(uni) && currentStudentsByUni.get(uni)!.length > 0) {
      return currentStudentsByUni.get(uni)!;
    }
    return currentStudentsAll;
  }

  const postRows: Prisma.PostCreateManyInput[] = [];
  const commentRows: Prisma.CommentCreateManyInput[] = [];
  const upvoteRows: Prisma.PostUpvoteCreateManyInput[] = [];
  const upvoteCounts = new Map<string, number>();

  for (const channel of channels) {
    const pool = poolForChannel(channel.id);
    if (pool.length === 0) continue;
    const studentPool = currentStudentPoolFor(channel.universityName);

    // --- Question posts (2-4 per channel) ---
    const questionCount = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < questionCount; i++) {
      const authorId = pick(rng, pool);
      const voice = voiceForUser(authorId);
      const major = studentMajors.get(authorId) ?? pick(rng, ["Computer Science", "Biology", "Economics", "Psychology", "Political Science"]);
      const { title, body } = buildQuestionPost(rng, voice, major);
      const createdAt = randomBetween(new Date(NOW.getTime() - 60 * 24 * 3600 * 1000), NOW);
      const postId = randomUUID();
      postRows.push({ id: postId, authorId, channelId: channel.id, title, body, mediaUrls: [], upvotes: 0, shareCount: 0, createdAt, updatedAt: createdAt });

      // A few regular reactions...
      const regularCount = 1 + Math.floor(rng() * 3);
      const commenterIds = pickN(rng, pool.filter((id) => id !== authorId), regularCount);
      for (const commenterId of commenterIds) {
        const cVoice = voiceForUser(commenterId);
        const cCreatedAt = new Date(createdAt.getTime() + rng() * 4 * 24 * 3600 * 1000);
        commentRows.push({ id: randomUUID(), postId, authorId: commenterId, body: buildComment(rng, cVoice, false), createdAt: cCreatedAt, updatedAt: cCreatedAt });
      }
      // ...and 1-3 replies explicitly framed as coming from a current student.
      const studentReplyCount = 1 + Math.floor(rng() * 3);
      const studentReplyAuthors = pickN(rng, studentPool.filter((id) => id !== authorId), studentReplyCount);
      for (const studentId of studentReplyAuthors) {
        const sVoice = voiceForUser(studentId);
        const sCreatedAt = new Date(createdAt.getTime() + rng() * 5 * 24 * 3600 * 1000);
        commentRows.push({
          id: randomUUID(), postId, authorId: studentId,
          body: buildCurrentStudentReply(rng, sVoice, channel.universityName ?? undefined),
          createdAt: sCreatedAt, updatedAt: sCreatedAt
        });
      }

      const upvoterCount = Math.floor(Math.pow(rng(), 1.6) * Math.min(60, pool.length));
      for (const uid of pickN(rng, pool, upvoterCount)) {
        upvoteRows.push({ id: randomUUID(), postId, userId: uid, createdAt: new Date(createdAt.getTime() + rng() * 3 * 24 * 3600 * 1000) });
      }
      upvoteCounts.set(postId, upvoterCount);
    }

    // --- Hot-take posts (1-3 per channel), with real argument threads in the comments ---
    const hotTakeCount = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < hotTakeCount; i++) {
      const authorId = pick(rng, pool);
      const voice = voiceForUser(authorId);
      const { title, body } = buildHotTakePost(rng, voice);
      const createdAt = randomBetween(new Date(NOW.getTime() - 60 * 24 * 3600 * 1000), NOW);
      const postId = randomUUID();
      postRows.push({ id: postId, authorId, channelId: channel.id, title, body, mediaUrls: [], upvotes: 0, shareCount: 0, createdAt, updatedAt: createdAt });

      // One or two full argument threads (root + pushback + sometimes a third voice).
      const threadCount = 1 + (chance(rng, 0.6) ? 1 : 0);
      for (let t = 0; t < threadCount; t++) {
        const participantIds = pickN(rng, pool.filter((id) => id !== authorId), 3);
        if (participantIds.length < 2) continue;
        const voices = participantIds.map(voiceForUser);
        const thread = buildArgumentThread(rng, voices);
        const idsByIndex: string[] = [];
        thread.forEach((item, idx) => {
          const id = randomUUID();
          idsByIndex.push(id);
          const parentId = item.parentIndex === null ? null : idsByIndex[item.parentIndex];
          const itemCreatedAt = new Date(createdAt.getTime() + rng() * 4 * 24 * 3600 * 1000);
          commentRows.push({
            id, postId, authorId: participantIds[idx % participantIds.length], parentId,
            body: item.body, createdAt: itemCreatedAt, updatedAt: itemCreatedAt
          });
        });
      }
      // Plus a couple of regular reactions so it's not 100% arguing.
      const regularCount = Math.floor(rng() * 3);
      const commenterIds = pickN(rng, pool.filter((id) => id !== authorId), regularCount);
      for (const commenterId of commenterIds) {
        const cVoice = voiceForUser(commenterId);
        const cCreatedAt = new Date(createdAt.getTime() + rng() * 4 * 24 * 3600 * 1000);
        commentRows.push({ id: randomUUID(), postId, authorId: commenterId, body: buildComment(rng, cVoice, false), createdAt: cCreatedAt, updatedAt: cCreatedAt });
      }

      const upvoterCount = Math.floor(Math.pow(rng(), 1.4) * Math.min(80, pool.length));
      for (const uid of pickN(rng, pool, upvoterCount)) {
        upvoteRows.push({ id: randomUUID(), postId, userId: uid, createdAt: new Date(createdAt.getTime() + rng() * 3 * 24 * 3600 * 1000) });
      }
      upvoteCounts.set(postId, upvoterCount);
    }
  }

  await insertBatched("question/hot-take posts", postRows, 2000, (c) => prisma.post.createMany({ data: c }));
  await insertBatched("comments (regular + current-student + argument threads)", commentRows, 2000, (c) => prisma.comment.createMany({ data: c }));
  await insertBatched("upvotes", upvoteRows, 4000, (c) => prisma.postUpvote.createMany({ data: c, skipDuplicates: true }));

  console.log("  Updating upvote counters...");
  for (const [postId, count] of upvoteCounts) {
    await prisma.post.update({ where: { id: postId }, data: { upvotes: count } }).catch(() => {});
  }

  console.log("\n=== DONE ===");
  console.log(`New posts: ${postRows.length}, new comments: ${commentRows.length}, new upvotes: ${upvoteRows.length}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
