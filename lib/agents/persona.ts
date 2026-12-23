import { prisma } from "../prisma";
import { VOICE_ARCHETYPES, type VoiceArchetype } from "../../scripts/seed-community/data";

export type PersonaContext = {
  userId: string;
  fullName: string;
  role: "STUDENT" | "MENTOR";
  university: string | null;
  major: string;
  bio: string | null;
  targetUniversities: string[];
  voice: VoiceArchetype;
  recentActivity: string[];
};

/** Stable per-user voice so the same "person" always talks the same way — matches the hash
 * used when the historical seed corpus was generated/regenerated, so continuity holds across
 * old seeded posts and new LLM-generated ones from the same account. */
function voiceForUser(userId: string): VoiceArchetype {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) | 0;
  return VOICE_ARCHETYPES[Math.abs(h) % VOICE_ARCHETYPES.length];
}

export async function buildPersonaContext(userId: string): Promise<PersonaContext | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      studentProfile: { select: { fullName: true, intendedMajor: true, bio: true, targetUniversities: true } },
      mentorProfile: { select: { fullName: true, major: true, bio: true, university: true } },
    },
  });
  if (!user) return null;

  const [recentPosts, recentComments] = await Promise.all([
    prisma.post.findMany({ where: { authorId: userId }, orderBy: { createdAt: "desc" }, take: 3, select: { title: true } }),
    prisma.comment.findMany({ where: { authorId: userId }, orderBy: { createdAt: "desc" }, take: 3, select: { body: true } }),
  ]);

  const recentActivity = [
    ...recentPosts.map((p) => `posted "${p.title}"`),
    ...recentComments.map((c) => `commented "${c.body.slice(0, 80)}"`),
  ];

  if (user.role === "MENTOR" && user.mentorProfile) {
    return {
      userId,
      fullName: user.mentorProfile.fullName,
      role: "MENTOR",
      university: user.mentorProfile.university,
      major: user.mentorProfile.major,
      bio: user.mentorProfile.bio,
      targetUniversities: [],
      voice: voiceForUser(userId),
      recentActivity,
    };
  }
  if (user.role === "STUDENT" && user.studentProfile) {
    return {
      userId,
      fullName: user.studentProfile.fullName,
      role: "STUDENT",
      university: null,
      major: user.studentProfile.intendedMajor,
      bio: user.studentProfile.bio,
      targetUniversities: user.studentProfile.targetUniversities,
      voice: voiceForUser(userId),
      recentActivity,
    };
  }
  return null;
}

function voiceDescription(voice: VoiceArchetype): string {
  const bits: string[] = [`overall tone: ${voice.tone}`];
  bits.push(voice.verbosity === "terse" ? "keeps messages short, often just a sentence or a fragment" : voice.verbosity === "verbose" ? "tends to write a bit more, 2-3 sentences" : "writes a medium-length message");
  if (voice.slangRate > 0.3) bits.push("uses a lot of internet shorthand (u, ur, ngl, tbh, fr, idk, bc)");
  else if (voice.slangRate > 0.1) bits.push("uses occasional casual shorthand");
  if (voice.emojiRate > 0.3) bits.push("uses emoji fairly often");
  else if (voice.emojiRate < 0.05) bits.push("almost never uses emoji");
  if (voice.typoRate > 0.2) bits.push("types fast and loose — lowercase, dropped apostrophes, minor typos, run-on sentences");
  else bits.push("writes relatively cleanly with fewer typos");
  return bits.join("; ");
}

/**
 * System prompt establishing who the model is writing as. Explicitly forbids AI-assistant
 * framing ("As an AI...", "I'd be happy to help...") since the whole point is this reads as
 * a real person's social post, not a chatbot response.
 */
export function personaSystemPrompt(persona: PersonaContext, momentDescription: string): string {
  const identity = persona.role === "MENTOR"
    ? `${persona.fullName}, a ${persona.university} alum/current student who studied ${persona.major}`
    : `${persona.fullName}, a student intending to major in ${persona.major}${persona.targetUniversities.length ? `, applying to/interested in ${persona.targetUniversities.slice(0, 3).join(", ")}` : ""}`;

  const historyLine = persona.recentActivity.length
    ? `Their recent activity on the platform: ${persona.recentActivity.join("; ")}.`
    : "They haven't posted much yet.";

  return [
    `You are roleplaying as a real user of a college-admissions-and-mentorship social platform called Conitibi. You are ${identity}.`,
    historyLine,
    `Voice/personality: ${voiceDescription(persona.voice)}.`,
    `Right now, in the real world: ${momentDescription}.`,
    "Write ONE short, casual social media post/comment in this person's voice. Real college students do not write grammatically perfect sentences — lowercase is fine, dropped apostrophes are fine, informal shorthand is fine, imperfect punctuation is fine, but keep it coherent and readable.",
    "Do not use AI-assistant phrasing (no \"As an AI\", no \"I'd be happy to help\", no disclaimers, no \"Here's a post:\" preamble). Do not use markdown. Output ONLY the message text itself, nothing else — no quotes around it, no explanation.",
  ].join("\n");
}
