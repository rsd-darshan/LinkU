import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { postCreateSchema } from "@/lib/validation";
import { sanitizeText } from "@/lib/sanitize";
import { getCurrentDbUser } from "@/lib/auth";

// No ranking, no cached response — every load should genuinely reshuffle.
export const dynamic = "force-dynamic";

/** Fisher-Yates: uniform random order, re-rolled fresh on every request. */
function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// A handful of genuinely recent posts (freshness) plus a random sample across the *entire*
// table (variety) — sampling only "most recent N" left the feed dominated by today's posts,
// which are brand new and haven't accumulated comments yet.
const RECENT_SLICE = 15;
const RANDOM_SLICE = 95;

export async function GET(req: NextRequest) {
  try {
    const slug = req.nextUrl.searchParams.get("channel") || undefined;
    const currentUser = await getCurrentDbUser();

    let channelId: string | undefined;
    if (slug) {
      const channel = await prisma.channel.findUnique({ where: { slug }, select: { id: true } });
      if (!channel) return ok({ posts: [] });
      channelId = channel.id;
    }
    const whereFragment = channelId ? Prisma.sql`WHERE "channelId" = ${channelId}` : Prisma.empty;

    const [recentIdRows, randomIdRows] = await Promise.all([
      prisma.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT id FROM "Post" ${whereFragment} ORDER BY "createdAt" DESC LIMIT ${RECENT_SLICE}`
      ),
      prisma.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT id FROM "Post" ${whereFragment} ORDER BY random() LIMIT ${RANDOM_SLICE}`
      )
    ]);
    const sampledIds = Array.from(new Set([...recentIdRows.map((r) => r.id), ...randomIdRows.map((r) => r.id)]));

    const basePosts = await prisma.post.findMany({
      where: { id: { in: sampledIds } },
      include: {
        _count: {
          select: { comments: true }
        },
        channel: {
          select: { id: true, slug: true, name: true, universityName: true }
        },
        author: {
          select: {
            id: true,
            role: true,
            imageUrl: true,
            profileSlug: true,
            studentProfile: { select: { fullName: true } },
            mentorProfile: { select: { fullName: true } }
          }
        }
      }
    });

    const posts = shuffle(basePosts);
    const upvotedPostIds = new Set<string>();
    if (currentUser && posts.length > 0) {
      const upvotes = await prisma.postUpvote.findMany({
        where: {
          userId: currentUser.id,
          postId: { in: posts.map((post) => post.id) }
        },
        select: { postId: true }
      });
      for (const upvote of upvotes) {
        upvotedPostIds.add(upvote.postId);
      }
    }

    return ok({
      posts: posts.map((post) => ({
        ...post,
        mediaUrls: Array.isArray(post.mediaUrls) ? post.mediaUrls : [],
        commentCount: post._count.comments,
        hasUpvoted: upvotedPostIds.has(post.id)
      }))
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const currentUser = await requireUser();
    const payload = postCreateSchema.parse(await req.json());

    const created = await prisma.post.create({
      data: {
        authorId: currentUser.id,
        title: sanitizeText(payload.title),
        body: sanitizeText(payload.body),
        mediaUrls: payload.mediaUrls,
        channelId: null
      },
      include: {
        _count: { select: { comments: true } },
        channel: {
          select: { id: true, slug: true, name: true, universityName: true }
        },
        author: {
          select: {
            id: true,
            role: true,
            imageUrl: true,
            profileSlug: true,
            studentProfile: { select: { fullName: true } },
            mentorProfile: { select: { fullName: true } }
          }
        }
      }
    });

    const { _count, ...rest } = created;
    const post = {
      ...rest,
      mediaUrls: Array.isArray(rest.mediaUrls) ? rest.mediaUrls : [],
      commentCount: _count.comments,
      shareCount: rest.shareCount,
      hasUpvoted: false
    };

    return ok({ post }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
