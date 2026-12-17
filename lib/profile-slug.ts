import { prisma } from "@/lib/prisma";

/** Lowercase alphanumeric, no spaces/punctuation, capped to a reasonable length. */
export function slugifyBase(input: string): string {
  const cleaned = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents (José -> jose)
    .replace(/[^a-z0-9]+/g, "");
  return cleaned.slice(0, 30) || "user";
}

function randomSuffix(): string {
  return String(Math.floor(100 + Math.random() * 900)); // 100-999
}

/**
 * Assigns a unique profile slug like "josemartins-482" (name + random 3-digit
 * differentiator, since names collide constantly at this scale). For single-user runtime
 * use (new signups, onboarding) — retries against the live unique constraint. For bulk
 * backfilling many users at once, generate slugs in memory instead (see
 * scripts/backfill-profile-slugs.ts) rather than calling this in a loop.
 */
export async function assignProfileSlug(userId: string, displayName: string): Promise<string> {
  const base = slugifyBase(displayName);
  let lastErr: unknown;
  for (let attempt = 0; attempt < 20; attempt++) {
    const slug = `${base}-${randomSuffix()}`;
    try {
      await prisma.user.update({ where: { id: userId }, data: { profileSlug: slug } });
      return slug;
    } catch (err) {
      lastErr = err; // unique constraint violation — try another random suffix
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Failed to generate a unique profile slug");
}
