import { agentsConfig } from "./config";
import { agentsLogger } from "./logger";

export type HfMessage = { role: "system" | "user" | "assistant"; content: string };

/**
 * Calls Hugging Face's OpenAI-compatible Inference Providers router
 * (https://huggingface.co/docs/inference-providers/en/tasks/chat-completion).
 */
export async function hfChat(messages: HfMessage[], options?: { model?: string; maxTokens?: number; temperature?: number }): Promise<string> {
  const apiKey = agentsConfig.huggingFace.apiKey;
  if (!apiKey) {
    throw new Error("HF_TOKEN not configured");
  }

  const model = options?.model ?? agentsConfig.huggingFace.model;
  const url = `${agentsConfig.huggingFace.baseUrl}/chat/completions`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: options?.maxTokens ?? 150,
      temperature: options?.temperature ?? 1.0,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    agentsLogger.error("HF API error", { status: res.status, body: text.slice(0, 500) });
    throw new Error(`HF API error: ${res.status}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
    error?: { message?: string };
  };

  if (data.error?.message) throw new Error(data.error.message);
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("Empty response from HF");
  return content;
}

/**
 * Strips common LLM scaffolding (surrounding quotes, "Here's a post:" preambles, markdown)
 * that a raw chat model tends to add even when told not to — real people never write "Sure,
 * here's my reply:" before their reply.
 */
export function sanitizeLlmSocialText(raw: string, maxLength = 600): string {
  let text = raw.trim();

  // Drop a leading preamble line like "Here's a casual reply:" if the model added one.
  const preambleMatch = text.match(/^(here'?s?|sure,?|okay,?|ok,?)\b[^\n]{0,80}:\s*\n?/i);
  if (preambleMatch) text = text.slice(preambleMatch[0].length);

  // Strip wrapping quotes the model sometimes adds around the whole reply.
  text = text.replace(/^["'“]([\s\S]*)["'”]$/, "$1");

  // Collapse to a single line for short-form content (posts/comments aren't multi-paragraph
  // here), then squeeze whitespace.
  text = text.replace(/\n+/g, " ").replace(/\s{2,}/g, " ").trim();

  if (text.length > maxLength) text = `${text.slice(0, maxLength).trim()}`;
  return text;
}
