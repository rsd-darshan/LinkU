import { randomUUID } from "node:crypto";
import { PrismaClient, Prisma } from "@prisma/client";
import { FIRST_NAMES, LAST_NAMES, COUNTRIES, MAJORS, US_UNIVERSITIES_EXPANDED, VOICE_ARCHETYPES, ACHIEVEMENT_POOL } from "./data";
import {
  makeRng, pick, pickN, chance, slugifyChannel,
  buildAlumniPost, buildApplicantPost, buildComment,
  buildPreDecisionPost, buildDecisionPost, buildDecisionComment, type DecisionOutcome
} from "./content";
import { IVY_DAY_2026, IVY_SCHOOLS, ED_NOTIFICATION_2025, GENERIC_RD_WINDOW_START, GENERIC_RD_WINDOW_END, COMMENCEMENT_2026 } from "./data-events";

const SEED = Number(process.env.SEED_RNG || 77);
const prisma = new PrismaClient();
const rng = makeRng(SEED);
const NOW = new Date();

const ULTRA_SELECTIVE = new Set([...IVY_SCHOOLS, "Stanford University", "MIT", "Caltech"]);
const SELECTIVE = new Set([
  "Duke University", "Northwestern University", "University of Michigan", "UC Berkeley", "UCLA",
  "Georgetown University", "Carnegie Mellon University", "NYU", "University of Notre Dame",
  "Vanderbilt University", "Rice University", "Johns Hopkins University", "Williams College",
  "Amherst College", "Swarthmore College", "Pomona College", "Wellesley College"
]);
function selectivityFor(uni: string): "ultra" | "selective" | "broad" {
  if (ULTRA_SELECTIVE.has(uni)) return "ultra";
  if (SELECTIVE.has(uni)) return "selective";
  return "broad";
}
function outcomeFor(uni: string): DecisionOutcome {
  const tier = selectivityFor(uni);
  const r = rng();
  if (tier === "ultra") return r < 0.08 ? "ACCEPTED" : r < 0.20 ? "WAITLISTED" : "REJECTED";
  if (tier === "selective") return r < 0.20 ? "ACCEPTED" : r < 0.35 ? "WAITLISTED" : "REJECTED";
  return r < 0.55 ? "ACCEPTED" : r < 0.65 ? "WAITLISTED" : "REJECTED";
}

function randomBetween(start: Date, end: Date): Date {
  return new Date(start.getTime() + rng() * (end.getTime() - start.getTime()));
}

async function insertBatched<T>(label: string, rows: T[], size: number, fn: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) {
    await fn(rows.slice(i, i + size));
  }
  console.log(`  ${label}: ${rows.length} done`);
}

type NewPersona = {
  userId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  major: string;
  role: "STUDENT" | "MENTOR";
  kind: "alumni" | "current" | "applicant";
};

async function main() {
  console.log("=== Expanding university coverage: current students, more alumni, decision-day posts ===");

  const existingChannels = await prisma.channel.findMany({ where: { universityName: { not: null } }, select: { universityName: true } });
  const existingUniSet = new Set(existingChannels.map((c) => c.universityName as string));
  const newUniversities = US_UNIVERSITIES_EXPANDED.filter((u) => !existingUniSet.has(u));
  console.log(`Already have channels for ${existingUniSet.size} universities. Adding ${newUniversities.length} more.`);

  // 1. New personas for the new universities: alumni + current students + applicants.
  const userRows: Prisma.UserCreateManyInput[] = [];
  const studentRows: Prisma.StudentProfileCreateManyInput[] = [];
  const mentorRows: Prisma.MentorProfileCreateManyInput[] = [];
  const personaByUniversity = new Map<string, { alumni: NewPersona[]; current: NewPersona[]; applicants: NewPersona[] }>();
  const allNewUserIds: string[] = [];

  function makePersona(role: "STUDENT" | "MENTOR", kind: NewPersona["kind"]): NewPersona {
    const firstName = pick(rng, FIRST_NAMES);
    const lastName = pick(rng, LAST_NAMES);
    const userId = randomUUID();
    allNewUserIds.push(userId);
    return { userId, firstName, lastName, fullName: `${firstName} ${lastName}`, major: pick(rng, MAJORS), role, kind };
  }

  for (const uni of newUniversities) {
    const alumniCount = 8 + Math.floor(rng() * 20);
    const currentCount = 8 + Math.floor(rng() * 20);
    const applicantCount = 20 + Math.floor(rng() * 60);

    const alumni: NewPersona[] = [];
    const current: NewPersona[] = [];
    const applicants: NewPersona[] = [];

    for (let i = 0; i < alumniCount; i++) alumni.push(makePersona("MENTOR", "alumni"));
    for (let i = 0; i < currentCount; i++) current.push(makePersona("MENTOR", "current"));
    for (let i = 0; i < applicantCount; i++) applicants.push(makePersona("STUDENT", "applicant"));

    personaByUniversity.set(uni, { alumni, current, applicants });

    const joinedAt = randomBetween(new Date(NOW.getTime() - 300 * 24 * 3600 * 1000), NOW);
    for (const p of [...alumni, ...current]) {
      const country = pick(rng, COUNTRIES);
      userRows.push({ id: p.userId, clerkId: `synthetic_${randomUUID()}`, email: `${p.firstName.toLowerCase()}.${p.lastName.toLowerCase()}.${p.userId.slice(0, 6)}@conitibi-synthetic-demo.com`, role: "MENTOR", isActive: true, createdAt: joinedAt, updatedAt: joinedAt });
      const isCurrent = p.kind === "current";
      mentorRows.push({
        id: randomUUID(), userId: p.userId, fullName: p.fullName, country,
        university: uni, major: p.major,
        graduationYear: isCurrent ? 2026 + Math.floor(rng() * 3) : 2019 + Math.floor(rng() * 6),
        acceptedUniversities: [uni], scholarships: [],
        hourlyRateCents: 2000 + Math.floor(rng() * 13000),
        availableTimeSlots: [],
        verificationStatus: "APPROVED", verificationBadge: chance(rng, 0.7),
        averageRating: new Prisma.Decimal(0), reviewCount: 0,
        bio: isCurrent
          ? `Current student at ${uni} studying ${p.major}. Happy to talk about what it's actually like here right now.`
          : `${uni} grad, studied ${p.major}. Mentoring students navigating the same path.`,
        createdAt: joinedAt, updatedAt: joinedAt
      });
    }
    for (const p of applicants) {
      const country = pick(rng, COUNTRIES);
      userRows.push({ id: p.userId, clerkId: `synthetic_${randomUUID()}`, email: `${p.firstName.toLowerCase()}.${p.lastName.toLowerCase()}.${p.userId.slice(0, 6)}@conitibi-synthetic-demo.com`, role: "STUDENT", isActive: true, createdAt: joinedAt, updatedAt: joinedAt });
      studentRows.push({
        id: randomUUID(), userId: p.userId, fullName: p.fullName, country,
        gpa: new Prisma.Decimal((2.8 + rng() * 1.15).toFixed(2)),
        satScore: chance(rng, 0.6) ? 950 + Math.floor(rng() * 650) : null,
        actScore: null, intendedMajor: p.major,
        targetUniversities: [uni, ...pickN(rng, US_UNIVERSITIES_EXPANDED, 1 + Math.floor(rng() * 3))],
        bio: `Applying to ${uni} and a few others. ${p.major} hopeful.`,
        achievements: pickN(rng, ACHIEVEMENT_POOL, Math.floor(rng() * 3)),
        isVisible: true, createdAt: joinedAt, updatedAt: joinedAt
      });
    }
  }

  await insertBatched("New users", userRows, 2000, (c) => prisma.user.createMany({ data: c }));
  await insertBatched("New student profiles", studentRows, 2000, (c) => prisma.studentProfile.createMany({ data: c }));
  await insertBatched("New mentor profiles", mentorRows, 2000, (c) => prisma.mentorProfile.createMany({ data: c }));

  // 2. Channels for the new universities.
  const existingSlugs = new Set((await prisma.channel.findMany({ select: { slug: true } })).map((c) => c.slug));
  const channelRows: Prisma.ChannelCreateManyInput[] = [];
  const channelByUni = new Map<string, string>();
  for (const uni of newUniversities) {
    let slug = slugifyChannel(uni);
    let n = 1;
    while (existingSlugs.has(slug)) { slug = slugifyChannel(uni, n); n++; }
    existingSlugs.add(slug);
    const cohort = personaByUniversity.get(uni)!;
    const creatorId = cohort.alumni[0]?.userId ?? cohort.current[0]?.userId ?? cohort.applicants[0]?.userId;
    if (!creatorId) continue;
    const id = randomUUID();
    channelRows.push({
      id, name: uni, slug, universityName: uni, createdById: creatorId,
      description: `Community for alumni, current students, and applicants of ${uni}.`,
      createdAt: randomBetween(new Date(NOW.getTime() - 300 * 24 * 3600 * 1000), NOW), updatedAt: NOW
    });
    channelByUni.set(uni, id);
  }
  await insertBatched("New university channels", channelRows, 200, (c) => prisma.channel.createMany({ data: c }));

  const membershipRows: Prisma.ChannelMemberCreateManyInput[] = [];
  for (const [uni, channelId] of channelByUni) {
    const cohort = personaByUniversity.get(uni)!;
    for (const p of [...cohort.alumni, ...cohort.current, ...cohort.applicants]) {
      membershipRows.push({ id: randomUUID(), channelId, userId: p.userId, createdAt: randomBetween(new Date(NOW.getTime() - 250 * 24 * 3600 * 1000), NOW) });
    }
  }
  await insertBatched("New channel memberships", membershipRows, 3000, (c) => prisma.channelMember.createMany({ data: c, skipDuplicates: true }));

  // 3. Alumni + current-student + applicant posts (same pattern as add-university-content.ts).
  const postRows: Prisma.PostCreateManyInput[] = [];
  const commentRows: Prisma.CommentCreateManyInput[] = [];
  type NewPost = { id: string; university: string };
  const newPosts: NewPost[] = [];

  for (const [uni, channelId] of channelByUni) {
    const cohort = personaByUniversity.get(uni)!;
    const commencement = COMMENCEMENT_2026[uni];

    for (const alum of pickN(rng, cohort.alumni, Math.min(cohort.alumni.length, 12))) {
      const voice = pick(rng, VOICE_ARCHETYPES);
      const { title, body } = buildAlumniPost(rng, voice, uni, alum.major);
      const createdAt = commencement && chance(rng, 0.3) ? new Date(commencement.getTime() + rng() * 5 * 24 * 3600 * 1000) : randomBetween(new Date(NOW.getTime() - 300 * 24 * 3600 * 1000), NOW);
      const id = randomUUID();
      postRows.push({ id, authorId: alum.userId, channelId, title, body, mediaUrls: [], upvotes: 0, shareCount: 0, createdAt, updatedAt: createdAt });
      newPosts.push({ id, university: uni });
    }
    for (const cur of pickN(rng, cohort.current, Math.min(cohort.current.length, 12))) {
      const voice = pick(rng, VOICE_ARCHETYPES);
      const { title, body } = buildAlumniPost(rng, voice, uni, cur.major); // reuse pool; reads fine for "here right now" voice too
      const createdAt = randomBetween(new Date(NOW.getTime() - 200 * 24 * 3600 * 1000), NOW);
      const id = randomUUID();
      postRows.push({ id, authorId: cur.userId, channelId, title, body, mediaUrls: [], upvotes: 0, shareCount: 0, createdAt, updatedAt: createdAt });
      newPosts.push({ id, university: uni });
    }
    for (const applicant of pickN(rng, cohort.applicants, Math.min(cohort.applicants.length, 20))) {
      const voice = pick(rng, VOICE_ARCHETYPES);
      const { title, body } = buildApplicantPost(rng, voice, uni);
      const createdAt = randomBetween(new Date(NOW.getTime() - 260 * 24 * 3600 * 1000), IVY_DAY_2026 < NOW ? NOW : new Date(NOW.getTime() - 30 * 24 * 3600 * 1000));
      const id = randomUUID();
      postRows.push({ id, authorId: applicant.userId, channelId, title, body, mediaUrls: [], upvotes: 0, shareCount: 0, createdAt, updatedAt: createdAt });
      newPosts.push({ id, university: uni });
    }
  }
  await insertBatched("New university posts", postRows, 2000, (c) => prisma.post.createMany({ data: c }));

  const upvoteRows: Prisma.PostUpvoteCreateManyInput[] = [];
  const upvoteCounts = new Map<string, number>();
  for (const post of newPosts) {
    const cohort = personaByUniversity.get(post.university)!;
    const pool = [...cohort.alumni, ...cohort.current, ...cohort.applicants].map((p) => p.userId);
    const commentCount = Math.floor(Math.pow(rng(), 2.4) * 20);
    const threadRoots: { id: string }[] = [];
    for (let i = 0; i < commentCount && pool.length > 0; i++) {
      const commenterId = pick(rng, pool);
      const voice = pick(rng, VOICE_ARCHETYPES);
      const isReply = threadRoots.length > 1 && chance(rng, 0.25);
      const id = randomUUID();
      const createdAt = randomBetween(new Date(NOW.getTime() - 200 * 24 * 3600 * 1000), NOW);
      commentRows.push({ id, postId: post.id, authorId: commenterId, parentId: isReply ? pick(rng, threadRoots).id : null, body: buildComment(rng, voice, isReply), createdAt, updatedAt: createdAt });
      threadRoots.push({ id });
    }
    const upvoterCount = Math.floor(Math.pow(rng(), 2) * Math.min(80, pool.length));
    for (const uid of pickN(rng, pool, upvoterCount)) {
      upvoteRows.push({ id: randomUUID(), postId: post.id, userId: uid, createdAt: randomBetween(new Date(NOW.getTime() - 200 * 24 * 3600 * 1000), NOW) });
    }
    upvoteCounts.set(post.id, upvoterCount);
  }
  await insertBatched("New post comments", commentRows, 2000, (c) => prisma.comment.createMany({ data: c }));
  await insertBatched("New post upvotes", upvoteRows, 4000, (c) => prisma.postUpvote.createMany({ data: c, skipDuplicates: true }));
  console.log("  Updating new-post upvote counters...");
  for (const [postId, count] of upvoteCounts) {
    await prisma.post.update({ where: { id: postId }, data: { upvotes: count } }).catch(() => {});
  }

  // 4. Decision-day posts, threaded through real applicants (new + pre-existing) with
  // narrative continuity: an earlier "applying" post before the decision, and familiar
  // commenters (people who already commented on this student's posts) congratulating.
  console.log("Building decision-day posts with continuity...");

  const existingApplicants = await prisma.studentProfile.findMany({
    select: { userId: true, targetUniversities: true, fullName: true, intendedMajor: true }
  });
  const decisionCandidates: { userId: string; uni: string; major: string }[] = [];
  for (const s of existingApplicants) {
    for (const uni of s.targetUniversities) {
      if (US_UNIVERSITIES_EXPANDED.includes(uni) || IVY_SCHOOLS.includes(uni)) {
        decisionCandidates.push({ userId: s.userId, uni, major: s.intendedMajor });
      }
    }
  }
  console.log(`  ${decisionCandidates.length} candidate (student, university) pairs found.`);

  // Prioritize Ivy candidates (exact real date) and cap total volume to keep this fast.
  const ivyCandidates = decisionCandidates.filter((c) => IVY_SCHOOLS.includes(c.uni));
  const otherCandidates = decisionCandidates.filter((c) => !IVY_SCHOOLS.includes(c.uni));
  const selectedIvy = pickN(rng, ivyCandidates, Math.min(ivyCandidates.length, 4000));
  const selectedOther = pickN(rng, otherCandidates, Math.min(otherCandidates.length, 6000));
  const selected = [...selectedIvy, ...selectedOther];

  // Channel lookup for posting location.
  const allChannels = await prisma.channel.findMany({ where: { universityName: { not: null } }, select: { id: true, universityName: true } });
  const channelByUniAll = new Map(allChannels.map((c) => [c.universityName as string, c.id]));

  const decisionPreRows: Prisma.PostCreateManyInput[] = [];
  const decisionPostRows: Prisma.PostCreateManyInput[] = [];
  const decisionCommentRows: Prisma.CommentCreateManyInput[] = [];
  const decisionUpvoteRows: Prisma.PostUpvoteCreateManyInput[] = [];

  // Find prior commenters per candidate author (continuity), in one batched query.
  const candidateAuthorIds = [...new Set(selected.map((c) => c.userId))];
  const priorComments = await prisma.comment.findMany({
    where: { post: { authorId: { in: candidateAuthorIds } } },
    select: { authorId: true, post: { select: { authorId: true } } },
    take: 20000
  });
  const priorCommentersByAuthor = new Map<string, Set<string>>();
  for (const c of priorComments) {
    const authorId = c.post.authorId;
    if (!priorCommentersByAuthor.has(authorId)) priorCommentersByAuthor.set(authorId, new Set());
    if (c.authorId !== authorId) priorCommentersByAuthor.get(authorId)!.add(c.authorId);
  }

  const generalUserSample = (await prisma.user.findMany({ select: { id: true }, take: 3000 })).map((u) => u.id);

  for (const cand of selected) {
    const channelId = channelByUniAll.get(cand.uni);
    if (!channelId) continue;
    const voice = pick(rng, VOICE_ARCHETYPES);
    const isIvy = IVY_SCHOOLS.includes(cand.uni);
    const isEarlyRound = chance(rng, 0.35);

    const decisionDate = isIvy
      ? (isEarlyRound ? ED_NOTIFICATION_2025 : IVY_DAY_2026)
      : (isEarlyRound ? new Date(ED_NOTIFICATION_2025.getTime() + (rng() - 0.5) * 4 * 24 * 3600 * 1000) : randomBetween(GENERIC_RD_WINDOW_START, GENERIC_RD_WINDOW_END));
    if (decisionDate > NOW) continue; // don't post decisions that "haven't happened yet"

    // Earlier "applying" post, safely before the decision date.
    const preWindStart = new Date(decisionDate.getTime() - 150 * 24 * 3600 * 1000);
    const preWindEnd = new Date(decisionDate.getTime() - 14 * 24 * 3600 * 1000);
    if (preWindEnd > preWindStart) {
      const { title: preTitle, body: preBody } = buildPreDecisionPost(rng, voice, cand.uni);
      const preCreatedAt = randomBetween(preWindStart, preWindEnd);
      const preId = randomUUID();
      decisionPreRows.push({ id: preId, authorId: cand.userId, channelId, title: preTitle, body: preBody, mediaUrls: [], upvotes: 0, shareCount: 0, createdAt: preCreatedAt, updatedAt: preCreatedAt });
    }

    // Decision post on the real date.
    const outcome = outcomeFor(cand.uni);
    const { title, body } = buildDecisionPost(rng, voice, cand.uni, outcome);
    const decisionId = randomUUID();
    const decisionCreatedAt = new Date(decisionDate.getTime() + rng() * 5 * 3600 * 1000); // spread within a few hours of release
    decisionPostRows.push({ id: decisionId, authorId: cand.userId, channelId, title, body, mediaUrls: [], upvotes: 0, shareCount: 0, createdAt: decisionCreatedAt, updatedAt: decisionCreatedAt });

    // Comments: familiar commenters first (continuity), then a few general channel members.
    const familiar = [...(priorCommentersByAuthor.get(cand.userId) ?? [])];
    const commenterPool = [...pickN(rng, familiar, Math.min(familiar.length, 4)), ...pickN(rng, generalUserSample, 3 + Math.floor(rng() * 6))]
      .filter((id) => id !== cand.userId);
    for (const commenterId of commenterPool) {
      const cVoice = pick(rng, VOICE_ARCHETYPES);
      const cId = randomUUID();
      const cCreatedAt = new Date(decisionCreatedAt.getTime() + rng() * 3 * 24 * 3600 * 1000);
      decisionCommentRows.push({ id: cId, postId: decisionId, authorId: commenterId, body: buildDecisionComment(rng, cVoice, outcome), createdAt: cCreatedAt, updatedAt: cCreatedAt });
    }
    const upvoterCount = Math.floor(Math.pow(rng(), 1.5) * Math.min(60, generalUserSample.length));
    for (const uid of pickN(rng, generalUserSample, upvoterCount)) {
      decisionUpvoteRows.push({ id: randomUUID(), postId: decisionId, userId: uid, createdAt: new Date(decisionCreatedAt.getTime() + rng() * 2 * 24 * 3600 * 1000) });
    }
  }

  await insertBatched("Pre-decision 'applying' posts", decisionPreRows, 2000, (c) => prisma.post.createMany({ data: c }));
  await insertBatched("Decision-day posts", decisionPostRows, 2000, (c) => prisma.post.createMany({ data: c }));
  await insertBatched("Decision-post comments", decisionCommentRows, 2000, (c) => prisma.comment.createMany({ data: c }));
  await insertBatched("Decision-post upvotes", decisionUpvoteRows, 4000, (c) => prisma.postUpvote.createMany({ data: c, skipDuplicates: true }));

  console.log("  Updating decision-post upvote counters...");
  const decisionUpvoteCounts = new Map<string, number>();
  for (const row of decisionUpvoteRows) {
    decisionUpvoteCounts.set(row.postId as string, (decisionUpvoteCounts.get(row.postId as string) ?? 0) + 1);
  }
  for (const [postId, count] of decisionUpvoteCounts) {
    await prisma.post.update({ where: { id: postId }, data: { upvotes: count } }).catch(() => {});
  }

  console.log("\n=== DONE ===");
  console.log(`New universities added: ${newUniversities.length}`);
  console.log(`New users: ${userRows.length} (${mentorRows.length} alumni/current mentors, ${studentRows.length} applicants)`);
  console.log(`New channel posts: ${postRows.length}, comments: ${commentRows.length}, upvotes: ${upvoteRows.length}`);
  console.log(`Decision narratives: ${decisionPostRows.length} decision posts, ${decisionPreRows.length} pre-decision posts, ${decisionCommentRows.length} comments`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
