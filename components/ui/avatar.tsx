"use client";

import { useState } from "react";
import { clsx } from "clsx";

type AvatarProps = {
  /** Pre-computed photo URL from the API (real Clerk photo, or a generated avatar backfilled
   * onto every account) — see prisma/schema.prisma User.imageUrl and scripts/backfill-avatars.ts. */
  imageUrl?: string | null;
  /** Used for the initials fallback (missing image, or one that fails to load) and alt text. */
  name: string;
  /** Full sizing classes for both the image and the fallback circle, e.g. "h-12 w-12 text-base". */
  className?: string;
  /** Fallback gradient when there's no image to show. */
  gradientClassName?: string;
};

export function Avatar({
  imageUrl,
  name,
  className = "h-10 w-10 text-sm",
  gradientClassName = "from-brand-500 to-brand-700"
}: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const initial = name.trim().charAt(0).toUpperCase() || "?";

  if (!imageUrl || failed) {
    return (
      <span
        className={clsx(
          "flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-white shadow-sm",
          gradientClassName,
          className
        )}
        aria-hidden
      >
        {initial}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- DiceBear/Clerk-hosted, not a local asset next/image can optimize
    <img
      src={imageUrl}
      alt={name}
      className={clsx("shrink-0 rounded-full bg-page-subtle object-cover shadow-sm", className)}
      onError={() => setFailed(true)}
    />
  );
}
