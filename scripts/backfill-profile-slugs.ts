/**
 * One-time backfill: assign every existing user a profile slug (e.g. "josemartins-482").
 * Generates all slugs in memory (collision-checked against an in-process Set, since we
 * control the whole batch) then writes them in one batched SQL UPDATE per chunk — far faster
 * than one retry-loop Prisma call per user for 35k+ rows.
 */
import { PrismaClient, Prisma } from "@prisma/client";
import { slugifyBase } from "../lib/profile-slug";

const prisma = new PrismaClient();

function randomSuffix(): string {
  return String(Math.floor(100 + Math.random() * 900));
}

async function batchedUpdate(rows: { id: string; profileSlug: string }[], chunkSize = 2000) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const values = Prisma.join(chunk.map((r) => Prisma.sql`(${r.id}, ${r.profileSlug})`));
    await prisma.$executeRaw`
      UPDATE "User" AS u SET "profileSlug" = v.slug
      FROM (VALUES ${values}) AS v(id, slug)
      WHERE u.id = v.id
    `;
    console.log(`  ${Math.min(i + chunkSize, rows.length)}/${rows.length}`);
  }
}

async function main() {
  const users = await prisma.user.findMany({
    where: { profileSlug: null },
    select: {
      id: true,
      email: true,
      studentProfile: { select: { fullName: true } },
      mentorProfile: { select: { fullName: true } }
    }
  });
  console.log(`${users.length} users without a profileSlug.`);

  const used = new Set<string>();
  const updates: { id: string; profileSlug: string }[] = [];

  for (const user of users) {
    const displayName = user.studentProfile?.fullName || user.mentorProfile?.fullName || user.email.split("@")[0];
    const base = slugifyBase(displayName);
    let slug = `${base}-${randomSuffix()}`;
    let attempts = 0;
    // 900 three-digit slots per name is plenty most of the time, but this pool has 35k+
    // users drawn from a few thousand name combinations, so some names repeat far more than
    // that. Widen to a 6-digit suffix rather than let a collision through — correctness over
    // cosmetic consistency for the rare heavily-repeated name.
    while (used.has(slug)) {
      attempts++;
      slug = attempts < 30 ? `${base}-${randomSuffix()}` : `${base}-${Math.floor(100000 + Math.random() * 900000)}`;
    }
    used.add(slug);
    updates.push({ id: user.id, profileSlug: slug });
  }

  await batchedUpdate(updates);
  console.log("done.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
