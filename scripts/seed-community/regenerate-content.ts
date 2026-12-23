import { randomUUID } from "node:crypto";
import { PrismaClient, Prisma } from "@prisma/client";
import { VOICE_ARCHETYPES, type VoiceArchetype } from "./data";
import { makeRng, pickN, buildComment, buildDecisionComment, buildDecisionPost, buildPreDecisionPost, buildArgumentThread, type DecisionOutcome } from "./content";

const SEED = Number(process.env.SEED_RNG || 909);
const prisma = new PrismaClient();
const rng = makeRng(SEED);

/** Stable per-user voice so the same "person" always talks the same way across posts/comments. */
function hashToIndex(id: string, mod: number): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % mod;
}
function voiceForUser(userId: string): VoiceArchetype {
  return VOICE_ARCHETYPES[hashToIndex(userId, VOICE_ARCHETYPES.length)];
}

type Classification = DecisionOutcome | "PRE_DECISION" | null;

/** These marker substrings are unique to the old fixed opener/body pools that generated the
 * existing rows, so they reliably identify which builder produced a given post even after
 * applyVoice's punctuation/casing mangling (which never touches the marker words themselves). */
function classify(title: string, body: string): Classification {
  const t = `${title} ${body}`.toLowerCase();
  if (/no more editing the essay|application is officially in|app is in, send help|app is in, send|down to just waiting on|hit submit on|now the wait begins|submitted my application to/.test(t)) return "PRE_DECISION";
  if (/i got into|^im in\.|said yes|class of 2030|still shaking|refreshed the portal|cried in the middle of class|called my parents before|im screaming|checked the portal and im officially|months of waiting and it was worth|genuinely didnt think this was going to happen|screamed so loud my roommate|still processing this honestly|well it happened/.test(t)) return "ACCEPTED";
  if (/waitlist/.test(t)) return "WAITLISTED";
  if (/said no|rejection from|rejected me|decision is in and it wasnt|gonna be sad about it for a day|so thats a thing now/.test(t)) return "REJECTED";
  return null;
}

async function batchedUpdatePosts(rows: { id: string; title: string; body: string }[], chunkSize = 1000) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const values = Prisma.join(chunk.map((r) => Prisma.sql`(${r.id}, ${r.title}, ${r.body})`));
    await prisma.$executeRaw(Prisma.sql`
      UPDATE "Post" AS p SET title = v.title, body = v.body, "updatedAt" = now()
      FROM (VALUES ${values}) AS v(id, title, body)
      WHERE p.id = v.id
    `);
  }
  console.log(`  updated ${rows.length} posts`);
}

async function batchedUpdateComments(rows: { id: string; body: string }[], chunkSize = 3000) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const values = Prisma.join(chunk.map((r) => Prisma.sql`(${r.id}, ${r.body})`));
    await prisma.$executeRaw(Prisma.sql`
      UPDATE "Comment" AS c SET body = v.body, "updatedAt" = now()
      FROM (VALUES ${values}) AS v(id, body)
      WHERE c.id = v.id
    `);
    console.log(`  updated ${Math.min(i + chunkSize, rows.length)}/${rows.length} comments`);
  }
}

async function main() {
  console.log("=== Regenerating post/comment text: more human variety, fewer duplicates ===");

  const posts = await prisma.post.findMany({
    select: { id: true, title: true, body: true, authorId: true, createdAt: true, channel: { select: { universityName: true } } }
  });
  console.log(`Loaded ${posts.length} posts.`);

  const postOutcomeById = new Map<string, Classification>();
  const postUniById = new Map<string, string | null>();
  const postUpdates: { id: string; title: string; body: string }[] = [];

  for (const post of posts) {
    const outcome = classify(post.title, post.body);
    postOutcomeById.set(post.id, outcome);
    const uni = post.channel?.universityName ?? null;
    postUniById.set(post.id, uni);
    if (!outcome || !uni) continue;
    const voice = voiceForUser(post.authorId);
    const { title, body } = outcome === "PRE_DECISION" ? buildPreDecisionPost(rng, voice, uni) : buildDecisionPost(rng, voice, uni, outcome);
    postUpdates.push({ id: post.id, title, body });
  }
  console.log(`Regenerating ${postUpdates.length} decision/pre-decision posts...`);
  await batchedUpdatePosts(postUpdates);

  const comments = await prisma.comment.findMany({ select: { id: true, postId: true, authorId: true, parentId: true } });
  console.log(`Loaded ${comments.length} comments.`);
  const commentUpdates: { id: string; body: string }[] = [];
  let done = 0;
  for (const c of comments) {
    const voice = voiceForUser(c.authorId);
    const outcome = postOutcomeById.get(c.postId);
    const uni = postUniById.get(c.postId) ?? undefined;
    const body = outcome === "ACCEPTED" || outcome === "WAITLISTED" || outcome === "REJECTED"
      ? buildDecisionComment(rng, voice, outcome, uni ?? undefined)
      : buildComment(rng, voice, c.parentId !== null);
    commentUpdates.push({ id: c.id, body });
    if (++done % 100000 === 0) console.log(`  generated ${done}/${comments.length}`);
  }
  console.log(`Regenerating ${commentUpdates.length} comments...`);
  await batchedUpdateComments(commentUpdates);

  if (process.env.SKIP_ARGUMENTS === "1") {
    console.log("SKIP_ARGUMENTS=1 set, skipping argument-thread injection (already run previously).");
    return;
  }

  // Bonus: thread real back-and-forth arguments onto a sample of existing posts so genuine
  // disagreement is visible in actual comment threads, not just isolated stance labels.
  console.log("Injecting argument threads onto a sample of posts...");
  const generalUserPool = (await prisma.user.findMany({ select: { id: true }, take: 6000 })).map((u) => u.id);
  const argumentSample = pickN(rng, posts, Math.min(4000, posts.length));
  const newCommentRows: Prisma.CommentCreateManyInput[] = [];
  for (const post of argumentSample) {
    const participantIds = pickN(rng, generalUserPool.filter((id) => id !== post.authorId), 3);
    if (participantIds.length < 2) continue;
    const voices = participantIds.map(voiceForUser);
    const thread = buildArgumentThread(rng, voices);
    const idsByIndex: string[] = [];
    thread.forEach((item, idx) => {
      const id = randomUUID();
      idsByIndex.push(id);
      const parentId = item.parentIndex === null ? null : idsByIndex[item.parentIndex];
      const createdAt = new Date(post.createdAt.getTime() + rng() * 4 * 24 * 3600 * 1000);
      newCommentRows.push({ id, postId: post.id, authorId: participantIds[idx % participantIds.length], parentId, body: item.body, createdAt, updatedAt: createdAt });
    });
  }
  for (let i = 0; i < newCommentRows.length; i += 3000) {
    await prisma.comment.createMany({ data: newCommentRows.slice(i, i + 3000) });
  }
  console.log(`  added ${newCommentRows.length} argument-thread comments across ${argumentSample.length} posts`);

  console.log("\n=== DONE ===");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
