/**
 * One-time backfill: give every user a profile photo.
 *   - Real (Clerk-authenticated) accounts: snapshot their actual Clerk photo into the DB,
 *     if they have one. This trades "always live" for "no external API call on every page
 *     load" — acceptable for this app's scale; re-run this script if someone updates theirs.
 *   - Synthetic accounts (the vast majority): a deterministic DiceBear avatar seeded by their
 *     user id, so it's stable across runs without needing to store anything but the URL.
 */
import { PrismaClient } from "@prisma/client";
import { clerkClient } from "@clerk/nextjs/server";

const prisma = new PrismaClient();
const SYNTHETIC_PREFIX = "synthetic_";
const DICEBEAR_STYLE = "notionists";

function dicebearUrl(seed: string): string {
  return `https://api.dicebear.com/9.x/${DICEBEAR_STYLE}/svg?seed=${encodeURIComponent(seed)}`;
}

async function main() {
  const users = await prisma.user.findMany({ where: { imageUrl: null }, select: { id: true, clerkId: true } });
  console.log(`${users.length} users without an imageUrl.`);

  const real = users.filter((u) => !u.clerkId.startsWith(SYNTHETIC_PREFIX));
  const synthetic = users.filter((u) => u.clerkId.startsWith(SYNTHETIC_PREFIX));
  console.log(`  ${real.length} real accounts, ${synthetic.length} synthetic accounts.`);

  if (real.length > 0) {
    const clerk = await clerkClient();
    let fetched = 0;
    for (const user of real) {
      try {
        const clerkUser = await clerk.users.getUser(user.clerkId);
        const imageUrl = clerkUser.hasImage && clerkUser.imageUrl ? clerkUser.imageUrl : dicebearUrl(user.id);
        await prisma.user.update({ where: { id: user.id }, data: { imageUrl } });
        fetched++;
      } catch {
        await prisma.user.update({ where: { id: user.id }, data: { imageUrl: dicebearUrl(user.id) } });
      }
    }
    console.log(`  real accounts done (${fetched} had a real Clerk photo, rest got a generated avatar).`);
  }

  // The URL is a pure deterministic function of the id itself, so this is a single SQL
  // statement instead of one round trip per user.
  if (synthetic.length > 0) {
    const urlPrefix = `https://api.dicebear.com/9.x/${DICEBEAR_STYLE}/svg?seed=`;
    const updated = await prisma.$executeRaw`
      UPDATE "User" SET "imageUrl" = ${urlPrefix} || id
      WHERE "clerkId" LIKE ${`${SYNTHETIC_PREFIX}%`} AND "imageUrl" IS NULL
    `;
    console.log(`  synthetic accounts updated: ${updated}`);
  }

  console.log("done.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
