import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { badRequest, handleApiError, ok, tooManyRequests } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { reportCreateSchema } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";
import { sanitizeText } from "@/lib/sanitize";

export async function POST(req: NextRequest) {
  try {
    const currentUser = await requireUser();
    const rl = checkRateLimit(`report:${currentUser.id}`, 10, 10 * 60_000);
    if (!rl.allowed) return tooManyRequests(rl.retryAfterSeconds);

    const payload = reportCreateSchema.parse(await req.json());

    if (payload.reportedUserId === currentUser.id) {
      return badRequest("You cannot report yourself");
    }

    if (payload.reportedUserId) {
      const target = await prisma.user.findUnique({
        where: { id: payload.reportedUserId },
        select: { id: true }
      });
      if (!target) return badRequest("Reported user not found");
    }

    if (payload.reportedPostId) {
      const post = await prisma.post.findUnique({
        where: { id: payload.reportedPostId },
        select: { id: true }
      });
      if (!post) return badRequest("Reported post not found");
    }

    const report = await prisma.report.create({
      data: {
        reporterId: currentUser.id,
        reportedUserId: payload.reportedUserId ?? null,
        reportedPostId: payload.reportedPostId ?? null,
        reason: payload.reason,
        details: payload.details ? sanitizeText(payload.details) : null
      },
      select: { id: true, status: true, createdAt: true }
    });

    return ok({ report }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
