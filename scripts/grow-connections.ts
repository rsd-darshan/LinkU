/**
 * One-off backfill: the synthetic population's connection graph was too sparse (57% of
 * users had zero connections). Tops every active student/mentor up to a randomized target
 * connection count, skewed so most land around 10-24 with an occasional highly-connected
 * "popular" persona, without touching users who already comfortably exceed that.
 */
import { PrismaClient, Prisma } from "@prisma/client";
import { randomUUID } from "crypto";

const prisma = new PrismaClient();

function makeRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function targetConnections(rng: () => number): number {
  const base = 10 + Math.floor(rng() * 15); // 10-24
  if (rng() < 0.08) return base + 10 + Math.floor(rng() * 20); // ~8% "popular" personas: up to ~53
  return base;
}

function daysAgo(n: number) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}

function pairKey(a: string, b: string) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

async function main() {
  const rng = makeRng(42017);

  console.log("Loading user pool...");
  const pool = await prisma.user.findMany({
    where: { isActive: true, role: { in: ["STUDENT", "MENTOR"] } },
    select: { id: true }
  });
  const poolIds = pool.map((u) => u.id);
  console.log("pool size:", poolIds.length);

  console.log("Loading existing connections...");
  const existing = await prisma.connection.findMany({ select: { requesterId: true, receiverId: true } });
  console.log("existing connection rows:", existing.length);

  const pairSet = new Set<string>();
  const countMap = new Map<string, number>();
  for (const id of poolIds) countMap.set(id, 0);
  for (const c of existing) {
    pairSet.add(pairKey(c.requesterId, c.receiverId));
    if (countMap.has(c.requesterId)) countMap.set(c.requesterId, (countMap.get(c.requesterId) ?? 0) + 1);
    if (countMap.has(c.receiverId)) countMap.set(c.receiverId, (countMap.get(c.receiverId) ?? 0) + 1);
  }

  const newRows: Prisma.ConnectionCreateManyInput[] = [];
  let usersTopped = 0;

  for (const userId of poolIds) {
    const target = targetConnections(rng);
    let count = countMap.get(userId) ?? 0;
    if (count >= target) continue;
    usersTopped++;

    let attempts = 0;
    const needed = target - count;
    while (count < target && attempts < needed * 8) {
      attempts++;
      const otherId = poolIds[Math.floor(rng() * poolIds.length)];
      if (otherId === userId) continue;
      const key = pairKey(userId, otherId);
      if (pairSet.has(key)) continue;
      pairSet.add(key);

      const userIsRequester = rng() < 0.5;
      const requesterId = userIsRequester ? userId : otherId;
      const receiverId = userIsRequester ? otherId : userId;
      const status: "ACCEPTED" | "PENDING" = rng() < 0.82 ? "ACCEPTED" : "PENDING";
      const createdAt = daysAgo(Math.floor(rng() * 280) + 1);

      newRows.push({
        id: randomUUID(),
        requesterId,
        receiverId,
        status,
        createdAt,
        updatedAt: createdAt
      });

      count++;
      countMap.set(userId, count);
      countMap.set(otherId, (countMap.get(otherId) ?? 0) + 1);
    }
  }

  console.log("users topped up:", usersTopped);
  console.log("new connection rows to insert:", newRows.length);

  const BATCH = 5000;
  for (let i = 0; i < newRows.length; i += BATCH) {
    const chunk = newRows.slice(i, i + BATCH);
    await prisma.connection.createMany({ data: chunk, skipDuplicates: true });
    console.log(`inserted ${Math.min(i + BATCH, newRows.length)}/${newRows.length}`);
  }

  const totalAfter = await prisma.connection.count();
  console.log("total connections after:", totalAfter);
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
