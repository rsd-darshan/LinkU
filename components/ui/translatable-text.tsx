"use client";

import { useMemo, useState } from "react";
import { franc } from "franc-min";

/**
 * franc needs a decent run of text to guess a language reliably — below this it returns "und"
 * (undetermined) so often that offering translation on short strings would just be noise.
 */
const MIN_DETECTABLE_LENGTH = 20;

export function shouldOfferTranslation(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < MIN_DETECTABLE_LENGTH) return false;
  const code = franc(trimmed, { minLength: MIN_DETECTABLE_LENGTH });
  return code !== "eng" && code !== "und";
}

type TranslationState = "idle" | "loading" | "error";

export function useTranslation(text: string) {
  const [state, setState] = useState<TranslationState>("idle");
  const [translated, setTranslated] = useState<string | null>(null);
  const [showTranslated, setShowTranslated] = useState(false);
  const offer = useMemo(() => shouldOfferTranslation(text), [text]);

  async function toggle() {
    if (showTranslated) {
      setShowTranslated(false);
      return;
    }
    if (translated) {
      setShowTranslated(true);
      return;
    }
    setState("loading");
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text })
      });
      if (!res.ok) throw new Error("translate failed");
      const data = (await res.json()) as { alreadyEnglish: boolean; translated?: string };
      if (data.alreadyEnglish || !data.translated) {
        setState("idle");
        return;
      }
      setTranslated(data.translated);
      setShowTranslated(true);
      setState("idle");
    } catch {
      setState("error");
    }
  }

  return { offer, state, translated, showTranslated, toggle };
}

function TranslateToggleLink({
  state,
  showTranslated,
  onToggle
}: {
  state: TranslationState;
  showTranslated: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={state === "loading"}
      className="focus-ring mt-1 text-meta font-semibold text-brand-600 hover:text-brand-700 hover:underline disabled:opacity-60"
    >
      {state === "loading" ? "Translating..." : showTranslated ? "See original" : "Translate to English"}
      {state === "error" ? <span className="ml-1 text-ink-tertiary">(failed, try again)</span> : null}
    </button>
  );
}

type TranslatableTextProps = {
  text: string;
  className?: string;
};

/** Renders a single block of text (e.g. a comment body) with a "Translate to English" link
 * that only appears when the text is confidently detected as non-English. */
export function TranslatableText({ text, className }: TranslatableTextProps) {
  const { offer, state, translated, showTranslated, toggle } = useTranslation(text);

  return (
    <div>
      <p className={className}>{showTranslated && translated ? translated : text}</p>
      {offer ? <TranslateToggleLink state={state} showTranslated={showTranslated} onToggle={() => void toggle()} /> : null}
    </div>
  );
}

export { TranslateToggleLink };
