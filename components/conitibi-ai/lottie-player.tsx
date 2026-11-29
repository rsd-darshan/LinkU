"use client";

import { useDotlottieReady } from "@/lib/use-dotlottie-script";

type LottiePlayerProps = {
  src: string;
  className?: string;
  width?: number;
  height?: number;
};

export function LottiePlayer({
  src,
  className = "",
  width = 300,
  height = 300,
}: LottiePlayerProps) {
  const ready = useDotlottieReady();

  if (!ready) {
    return (
      <div
        className={`flex min-h-[300px] min-w-[300px] items-center justify-center rounded-input bg-slate-100/80 ${className}`}
        aria-hidden
      >
        <span className="text-body-sm text-slate-400">Loading…</span>
      </div>
    );
  }

  return (
    <div className={className} aria-hidden>
      {/* @ts-expect-error custom element dotlottie-wc */}
      <dotlottie-wc
        src={src}
        autoplay
        loop
        style={{ width, height }}
        className="rounded-input"
      />
    </div>
  );
}
