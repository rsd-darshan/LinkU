import { z } from "zod";

/** Accepts both Prisma's default cuid() IDs and the uuid()-based IDs used by bulk-seeded
 * accounts/content (assigned manually so FK relations could be wired up before insertion) —
 * both formats coexist in the same tables, so ID validation must be format-agnostic rather
 * than tied to one generator's output shape. */
const idSchema = z.string().min(1).max(50);

const optionalTrimmedString = (min: number, max: number) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().min(min).max(max).optional());

const optionalInt = (min: number, max: number) =>
  z.preprocess((value) => {
    if (value === "" || value === null || value === undefined) return undefined;
    return value;
  }, z.number().int().min(min).max(max).optional());

const optionalNumber = (min: number, max: number) =>
  z.preprocess((value) => {
    if (value === "" || value === null || value === undefined) return undefined;
    return value;
  }, z.number().min(min).max(max).optional());

const parsedDate = z.preprocess((value) => {
  if (value instanceof Date) return value;
  if (typeof value === "string" || typeof value === "number") return new Date(value);
  return value;
}, z.date());

const mediaUrlSchema = z.string().refine((value) => {
  if (value.startsWith("/")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}, "Invalid media URL");

export const onboardingSchema = z.object({
  role: z.enum(["STUDENT", "MENTOR", "ADMIN"]),
  fullName: z.string().min(2).max(100),
  country: z.string().min(2).max(80),
  gpa: optionalNumber(0, 5),
  satScore: optionalInt(400, 1600),
  actScore: optionalInt(1, 36),
  intendedMajor: optionalTrimmedString(2, 120),
  targetUniversities: z.array(z.string().min(2).max(120)).default([]),
  bio: optionalTrimmedString(1, 2000),
  achievements: z.array(z.string().max(300)).default([]),
  isVisible: z.boolean().default(true),
  university: optionalTrimmedString(2, 120),
  major: optionalTrimmedString(2, 120),
  graduationYear: optionalInt(1990, 2100),
  acceptedUniversities: z.array(z.string().min(2).max(120)).default([]),
  scholarships: z.array(z.string().min(2).max(120)).default([]),
  hourlyRateCents: optionalInt(1000, 100000),
  availableTimeSlots: z.array(parsedDate).default([])
});

export const bookingCreateSchema = z.object({
  mentorId: idSchema,
  startTime: parsedDate,
  durationMinutes: z.union([z.literal(30), z.literal(60)])
});

export const reviewCreateSchema = z.object({
  bookingId: idSchema,
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1000).optional()
});

export const connectionRequestSchema = z.object({
  receiverId: idSchema
});

export const connectionRespondSchema = z.object({
  connectionId: idSchema,
  action: z.enum(["ACCEPTED", "DECLINED"])
});

export const messageCreateSchema = z.object({
  receiverId: idSchema,
  body: z.string().min(1).max(2000),
  messageType: z.enum(["TEXT", "SHARED_POST"]).default("TEXT"),
  postId: idSchema.optional(),
  connectionId: idSchema.optional(),
  bookingId: idSchema.optional()
}).refine((data) => {
  if (data.messageType === "SHARED_POST" && !data.postId) {
    return false;
  }
  if (data.messageType === "TEXT" && data.postId) {
    return false;
  }
  return true;
}, {
  message: "postId is required when messageType is SHARED_POST",
  path: ["postId"]
});

export const channelCreateSchema = z.object({
  name: z.string().min(2).max(120),
  universityName: z.string().min(2).max(120).optional(),
  description: z.string().max(500).optional()
});

export const postCreateSchema = z.object({
  title: z.string().min(3).max(200),
  body: z.string().min(1).max(5000),
  mediaUrls: z.array(mediaUrlSchema).max(6).optional().default([])
});

export const channelPostCreateSchema = postCreateSchema.extend({
  channelSlug: z.string().min(2).max(160)
});

export const commentCreateSchema = z.object({
  body: z.string().min(1).max(1200),
  parentId: idSchema.optional()
});

export const translateSchema = z.object({
  text: z.string().min(1).max(2500)
});

/** Presigned upload: restrict content types and file name length. */
export const presignSchema = z.object({
  fileName: z.string().min(1).max(255),
  contentType: z.string().min(1).max(100).refine(
    (v) => /^[a-z0-9+-]+\/[a-z0-9+-.]+$/i.test(v),
    { message: "Invalid content type" }
  ),
});

export const universityStatsOverrideSchema = z.object({
  action: z.enum(["approve", "reject", "override"]),
  statisticsId: idSchema,
  gpa25: optionalNumber(0, 5),
  gpa50: optionalNumber(0, 5),
  gpa75: optionalNumber(0, 5),
  sat25: optionalInt(400, 1600),
  sat50: optionalInt(400, 1600),
  sat75: optionalInt(400, 1600),
  acceptanceRate: optionalNumber(0, 100),
  dataConfidenceScore: optionalInt(0, 100)
});

export const statisticsFromRawSchema = z.object({
  rawDataId: idSchema
});

export const universityCreateSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(160),
  country: optionalTrimmedString(2, 80)
});

export const mentorApproveSchema = z.object({
  mentorUserId: idSchema
});

export const userRemoveSchema = z.object({
  userId: idSchema
});

/** Agora channel names: <=64 chars, ASCII letters/digits and a limited symbol set. */
export const agoraTokenSchema = z.object({
  channelName: z.string().min(1).max(64).regex(
    /^[a-zA-Z0-9!#$%&()+\-:;<=.>?@[\]^_{|}~,]+$/,
    "Invalid channel name"
  )
});

export const bookingStatusSchema = z.object({
  status: z.enum(["COMPLETED", "CANCELED"])
});

export const callInviteSchema = z.object({
  to: idSchema
});

export const channelJoinSchema = z.object({
  channelId: idSchema
});

export const simulateMajorSchema = z.object({
  university_id: idSchema,
  simulated_major: z.string().min(2).max(120)
});

export const userStatusUpdateSchema = z.object({
  status: z.enum(["online", "offline", "away"]).optional(),
  isTyping: z.boolean().optional(),
  typingTo: z.string().max(64).optional()
});

export const reportCreateSchema = z.object({
  reportedUserId: idSchema.optional(),
  reportedPostId: idSchema.optional(),
  reason: z.enum(["SPAM", "HARASSMENT", "INAPPROPRIATE_CONTENT", "IMPERSONATION", "SCAM_OR_FRAUD", "OTHER"]),
  details: optionalTrimmedString(1, 1000)
}).refine((data) => Boolean(data.reportedUserId) !== Boolean(data.reportedPostId), {
  message: "Provide exactly one of reportedUserId or reportedPostId",
  path: ["reportedUserId"]
});

export const reportActionSchema = z.object({
  reportId: idSchema,
  action: z.enum(["RESOLVE", "DISMISS"])
});

export const notificationMarkReadSchema = z.object({
  notificationId: idSchema.optional(),
  markAll: z.boolean().optional()
}).refine((data) => Boolean(data.notificationId) !== Boolean(data.markAll), {
  message: "Provide exactly one of notificationId or markAll",
  path: ["notificationId"]
});
