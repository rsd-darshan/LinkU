"use client";

import { useDotlottieReady } from "@/lib/use-dotlottie-script";

const LOADING_LOTTIE_SRC =
  "https://lottie.host/7754b213-31f7-4084-9e81-3bf5fb5801f5/5FZzOl0L8e.lottie";

export function LottieLoading() {
  const ready = useDotlottieReady();

  return (
    <div
      className="relative flex min-h-[300px] min-w-[300px] items-center justify-center"
      aria-hidden
    >
      {/*
        Always-rendered fallback spinner. The Lottie asset is fetched at runtime from a
        third-party CDN (lottie.host); if that fetch fails, the custom element renders
        nothing. Keeping the spinner underneath (instead of hiding it once the *script*
        loads) means a loading state is still visible even when the animation itself
        fails to load.
      */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-brand-500" />
      </div>

      {ready && (
        // @ts-expect-error custom element dotlottie-wc
        <dotlottie-wc
          src={LOADING_LOTTIE_SRC}
          autoplay
          loop
          style={{ width: 300, height: 300, position: "relative" }}
        />
      )}
    </div>
  );
}
