"use client";

import { useCallback, useSyncExternalStore } from "react";

const DOTLOTTIE_SCRIPT = "https://unpkg.com/@lottiefiles/dotlottie-wc@0.9.3/dist/dotlottie-wc.js";

const loaded = new Set<string>();
const listeners = new Map<string, Set<() => void>>();

function notify(src: string) {
  listeners.get(src)?.forEach((cb) => cb());
}

function ensureLoading(src: string) {
  if (loaded.has(src) || document.querySelector(`script[data-dotlottie-loading="${src}"]`)) return;
  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing) {
    loaded.add(src);
    notify(src);
    return;
  }
  const script = document.createElement("script");
  script.src = src;
  script.type = "module";
  script.dataset.dotlottieLoading = src;
  script.onload = () => {
    loaded.add(src);
    notify(src);
  };
  document.head.appendChild(script);
}

/**
 * Whether the dotlottie-wc custom element script has loaded, kept in sync via
 * useSyncExternalStore so the server snapshot (always false) and the client's
 * post-hydration snapshot never disagree during the hydration render pass itself
 * (unlike a useState initializer that reads `document`, which can hydration-mismatch
 * when the script was already injected by an earlier client-side navigation).
 */
export function useDotlottieReady(): boolean {
  const subscribe = useCallback((callback: () => void) => {
    if (!listeners.has(DOTLOTTIE_SCRIPT)) listeners.set(DOTLOTTIE_SCRIPT, new Set());
    listeners.get(DOTLOTTIE_SCRIPT)!.add(callback);
    ensureLoading(DOTLOTTIE_SCRIPT);
    return () => listeners.get(DOTLOTTIE_SCRIPT)?.delete(callback);
  }, []);

  return useSyncExternalStore(
    subscribe,
    () => loaded.has(DOTLOTTIE_SCRIPT),
    () => false
  );
}
