import { NextRequest } from "next/server";
import { franc } from "franc-min";
import { requireUser } from "@/lib/auth";
import { handleApiError, ok, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { translateSchema } from "@/lib/validation";
import { hfChat, sanitizeLlmSocialText } from "@/lib/agents/hf";

const ALREADY_ENGLISH_MARKER = "ALREADY_ENGLISH";

export async function POST(request: NextRequest) {
  try {
    const currentUser = await requireUser();

    const rateLimit = checkRateLimit(`translate:${currentUser.id}`, 30, 10 * 60 * 1000);
    if (!rateLimit.allowed) {
      return tooManyRequests(rateLimit.retryAfterSeconds, "Too many translation requests, try again shortly");
    }

    const { text } = translateSchema.parse(await request.json());

    // Small instruct models don't reliably follow the "reply ALREADY_ENGLISH" instruction below
    // (they'll happily "translate" English into reworded English instead) — a deterministic
    // language check here catches that case without depending on the model's cooperation.
    if (franc(text, { minLength: 20 }) === "eng") {
      return ok({ alreadyEnglish: true });
    }

    const raw = await hfChat(
      [
        {
          role: "system",
          content:
            "You are a translation engine embedded in a social app. Detect the language of the user's message. " +
            `If it is already written in English, reply with exactly: ${ALREADY_ENGLISH_MARKER}. ` +
            "Otherwise, translate it into natural, fluent English. Reply with ONLY the translation — no quotes, no explanation, no language name."
        },
        { role: "user", content: text }
      ],
      { maxTokens: 400, temperature: 0.2 }
    );

    const cleaned = raw.trim();
    if (cleaned === ALREADY_ENGLISH_MARKER || cleaned.startsWith(ALREADY_ENGLISH_MARKER)) {
      return ok({ alreadyEnglish: true });
    }

    return ok({ alreadyEnglish: false, translated: sanitizeLlmSocialText(cleaned, 2500) });
  } catch (error) {
    return handleApiError(error);
  }
}
