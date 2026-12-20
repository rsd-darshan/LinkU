import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { badRequest, handleApiError, ok } from "@/lib/http";
import { userStatusUpdateSchema } from "@/lib/validation";

// In-memory store for user statuses (in production, use Redis or database)
const userStatuses = new Map<string, {
  status: 'online' | 'offline' | 'away';
  lastSeen: Date;
  isTyping: boolean;
  typingTo?: string;
}>();

type UserStatusResponse = {
  status: 'online' | 'offline' | 'away';
  lastSeen: string;
  isTyping: boolean;
  typingTo?: string;
};

const MAX_USER_IDS_PER_QUERY = 50;

// Heartbeat interval to clean up offline users
setInterval(() => {
  const now = new Date();
  for (const [, status] of userStatuses.entries()) {
    if (status.status !== 'offline' && now.getTime() - status.lastSeen.getTime() > 30000) {
      status.status = 'offline';
    }
  }
}, 10000);

export async function GET(request: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(request.url);
    const userIds = searchParams.get('userIds')?.split(',').filter(Boolean);

    if (!userIds || userIds.length === 0) {
      return badRequest('userIds is required');
    }

    const statuses: Record<string, UserStatusResponse> = {};
    for (const userId of userIds.slice(0, MAX_USER_IDS_PER_QUERY)) {
      const status = userStatuses.get(userId);
      if (status) {
        statuses[userId] = {
          status: status.status,
          lastSeen: status.lastSeen.toISOString(),
          isTyping: status.isTyping,
          typingTo: status.typingTo
        };
      } else {
        statuses[userId] = {
          status: 'offline',
          lastSeen: new Date().toISOString(),
          isTyping: false
        };
      }
    }

    return ok({ statuses });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const currentUser = await requireUser();
    const { status, isTyping, typingTo } = userStatusUpdateSchema.parse(await request.json());

    const currentStatus = userStatuses.get(currentUser.id) || {
      status: 'offline' as const,
      lastSeen: new Date(),
      isTyping: false
    };

    if (status) {
      currentStatus.status = status;
    }

    if (typeof isTyping === 'boolean') {
      currentStatus.isTyping = isTyping;
      currentStatus.typingTo = typingTo;
    }

    currentStatus.lastSeen = new Date();
    userStatuses.set(currentUser.id, currentStatus);

    return ok({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT() {
  try {
    const currentUser = await requireUser();

    const currentStatus = userStatuses.get(currentUser.id) || {
      status: 'online' as const,
      lastSeen: new Date(),
      isTyping: false
    };

    currentStatus.lastSeen = new Date();
    currentStatus.status = 'online';
    userStatuses.set(currentUser.id, currentStatus);

    return ok({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
