"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { StateMessage } from "@/components/ui/state-message";
import { useRouter } from "next/navigation";

type UserProfileData = {
  id: string;
  email: string;
  role: "STUDENT" | "MENTOR" | "ADMIN";
  createdAt: string;
  imageUrl?: string | null;
  profileSlug?: string | null;
  studentProfile: {
    fullName: string;
    country: string;
    gpa: number;
    intendedMajor: string;
    targetUniversities: string[];
    bio: string | null;
    achievements: string[];
  } | null;
  mentorProfile: {
    fullName: string;
    country: string;
    university: string;
    major: string;
    graduationYear: number;
    acceptedUniversities: string[];
    bio: string | null;
    verificationBadge: boolean;
  } | null;
  connectionStatus: "NONE" | "PENDING" | "ACCEPTED" | "DECLINED" | "SELF";
  _count: {
    posts: number;
    sentConnectionRequests: number;
    receivedConnectionRequests: number;
  };
  posts: Array<{
    id: string;
    title: string;
    body: string;
    mediaUrls: string[];
    createdAt: string;
    upvotes: number;
    channel: {
      id: string;
      slug: string;
      name: string;
      universityName: string | null;
    } | null;
    commentCount: number;
  }>;
};

type UserProfileClientProps = {
  userId: string;
  initialData: UserProfileData;
};

const REPORT_REASONS = [
  { value: "SPAM", label: "Spam" },
  { value: "HARASSMENT", label: "Harassment" },
  { value: "INAPPROPRIATE_CONTENT", label: "Inappropriate content" },
  { value: "IMPERSONATION", label: "Impersonation" },
  { value: "SCAM_OR_FRAUD", label: "Scam or fraud" },
  { value: "OTHER", label: "Other" }
] as const;

function CapIcon() {
  return (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 14l9-5-9-5-9 5 9 5zm0 0v7m-6-4.5V17c0 1.1 2.7 2 6 2s6-.9 6-2v-4.5" />
    </svg>
  );
}
function PinIcon() {
  return (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.243-4.243a8 8 0 1111.314 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  );
}
function ChartIcon() {
  return (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 19v-6m4 6V5m4 14v-9M5 19h14" />
    </svg>
  );
}
function BuildingIcon() {
  return (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 21h18M5 21V7l7-4 7 4v14M9 9h1m4 0h1m-6 4h1m4 0h1m-6 4h1m4 0h1" />
    </svg>
  );
}
function CalendarIcon() {
  return (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  );
}
function LinkIcon() {
  return (
    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13.828 10.172a4 4 0 010 5.656l-3 3a4 4 0 01-5.656-5.656l1.5-1.5M10.172 13.828a4 4 0 010-5.656l3-3a4 4 0 015.656 5.656l-1.5 1.5" />
    </svg>
  );
}

function FactRow({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-body-sm text-ink-secondary">
      <span className="text-ink-tertiary">{icon}</span>
      {children}
    </span>
  );
}

function TagCloud({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="text-caption font-semibold uppercase tracking-wide text-ink-tertiary">{label}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {items.map((item, idx) => (
          <span key={idx} className="chip-app min-h-0 px-2.5 py-1 text-caption">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

export function UserProfileClient({ userId, initialData }: UserProfileClientProps) {
  const router = useRouter();
  const [user, setUser] = useState<UserProfileData>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<(typeof REPORT_REASONS)[number]["value"]>("SPAM");
  const [reportDetails, setReportDetails] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  async function submitReport() {
    setReportSubmitting(true);
    setReportError(null);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportedUserId: userId,
          reason: reportReason,
          details: reportDetails.trim() || undefined
        })
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Failed to submit report");
      setReportSubmitted(true);
      setReportOpen(false);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "Failed to submit report");
    } finally {
      setReportSubmitting(false);
    }
  }

  // Guards against a classic stale-response race: the mount-time refreshConnectionStatus()
  // fetch can still be in flight when the user clicks Connect, and if it resolves *after*
  // the POST's optimistic update, it clobbers "PENDING" back to whatever stale status it
  // fetched before the connection existed. Each state-affecting call bumps this counter and
  // captures its own value; a result only gets applied if no newer call has started since.
  const connectionRequestSeq = useRef(0);

  const refreshConnectionStatus = useCallback(async () => {
    const seq = ++connectionRequestSeq.current;
    try {
      const response = await fetch(`/api/users/${userId}`);
      const data = (await response.json()) as { user?: UserProfileData; error?: string };
      if (seq !== connectionRequestSeq.current) return;
      if (response.ok && data.user) {
        setUser((prev) => ({ ...prev, connectionStatus: data.user!.connectionStatus }));
      }
    } catch {
      // Silently fail - connection status refresh is not critical
    }
  }, [userId]);

  async function sendConnectionRequest() {
    setLoading(true);
    setError(null);
    const seq = ++connectionRequestSeq.current;
    try {
      const response = await fetch("/api/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receiverId: userId })
      });
      const data = (await response.json()) as { error?: string; connection?: { id: string } };
      if (!response.ok) {
        // If connection already exists, refresh status instead of showing error
        if (data.error?.includes("already exists")) {
          await refreshConnectionStatus();
          return;
        }
        throw new Error(data.error || "Failed to send request");
      }
      if (seq === connectionRequestSeq.current) {
        setUser((prev) => ({ ...prev, connectionStatus: "PENDING" }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send request");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshConnectionStatus();
  }, [refreshConnectionStatus]);

  function copyProfileLink() {
    const url = `${window.location.origin}/profile/${user.profileSlug ?? userId}`;
    void navigator.clipboard.writeText(url).then(() => {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    });
  }

  const profile = user.studentProfile || user.mentorProfile;
  const fullName = user.studentProfile?.fullName || user.mentorProfile?.fullName || user.email.split("@")[0];
  const roleLabel = user.role === "STUDENT" ? "Student" : user.role === "MENTOR" ? "Mentor" : "Admin";
  const totalConnections = user._count.sentConnectionRequests + user._count.receivedConnectionRequests;

  return (
    <div className="page-content space-y-5">
      {/* Header card */}
      <div className="card-app-section overflow-hidden !p-0">
        <div className="relative h-36 overflow-hidden bg-gradient-to-br from-brand-400 via-brand-600 to-indigo-800 sm:h-48">
          {/* Fades the banner smoothly into the card background instead of cutting off in a
              hard line right behind the avatar/name. */}
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-page to-transparent" />
        </div>
        <div className="relative px-5 pb-5 sm:px-6 sm:pb-6">
          <div className="-mt-16 flex flex-col gap-4 sm:-mt-20 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-end gap-4">
              <Avatar
                imageUrl={user.imageUrl}
                name={fullName}
                className="h-28 w-28 border-4 border-page text-3xl shadow-lg sm:h-32 sm:w-32"
              />
              <div className="min-w-0 pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-title-sm font-bold text-ink sm:text-title">{fullName}</h1>
                  {user.mentorProfile?.verificationBadge && (
                    <span className="chip-app min-h-0 border-emerald-200 bg-emerald-50 px-2 py-0.5 text-caption text-emerald-700">
                      ✓ Verified
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-ink-secondary">
                  <span className="font-medium">{roleLabel}</span>
                  <span aria-hidden>·</span>
                  <span>Joined {new Date(user.createdAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:pb-1">
              {user.connectionStatus === "NONE" && (
                <Button onClick={sendConnectionRequest} disabled={loading}>
                  {loading ? "Connecting..." : "Connect"}
                </Button>
              )}
              {user.connectionStatus === "PENDING" && (
                <span className="chip-app min-h-0 border-amber-200 bg-amber-50 px-3.5 py-2 text-amber-700">Request pending</span>
              )}
              {user.connectionStatus === "ACCEPTED" && (
                <>
                  <span className="chip-app min-h-0 border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-700">
                    <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden /> Connected
                  </span>
                  <Button variant="secondary" onClick={() => router.push(`/messages?userId=${userId}`)}>
                    Message
                  </Button>
                </>
              )}
              {user.connectionStatus === "DECLINED" && (
                <span className="chip-app min-h-0 border-red-200 bg-red-50 px-3.5 py-2 text-red-700">Declined</span>
              )}
              {user.connectionStatus === "SELF" && (
                <Button variant="secondary" onClick={() => router.push("/profile")}>
                  Edit profile
                </Button>
              )}
              <button
                type="button"
                onClick={copyProfileLink}
                title="Copy profile link"
                className="focus-ring flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line text-ink-secondary transition hover:border-brand-300 hover:text-brand-600"
              >
                <LinkIcon />
              </button>
            </div>
          </div>

          {linkCopied && <p className="mt-2 text-caption font-medium text-emerald-600">Profile link copied.</p>}

          {/* Stats */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="chip-app min-h-0 px-3 py-1">
              <span className="font-bold text-ink">{user._count.posts}</span>&nbsp;posts
            </span>
            <span className="chip-app min-h-0 px-3 py-1">
              <span className="font-bold text-ink">{totalConnections}</span>&nbsp;connections
            </span>
            {user.profileSlug && (
              <span className="text-caption text-ink-tertiary">conitibi.app/profile/{user.profileSlug}</span>
            )}
          </div>

          {/* About */}
          {profile && (
            <div className="mt-6 border-t border-line pt-5">
              <p className="text-caption font-semibold uppercase tracking-wide text-ink-tertiary">About</p>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2">
                {user.studentProfile && (
                  <>
                    <FactRow icon={<CapIcon />}>{user.studentProfile.intendedMajor}</FactRow>
                    <FactRow icon={<PinIcon />}>{user.studentProfile.country}</FactRow>
                    <FactRow icon={<ChartIcon />}>GPA {user.studentProfile.gpa.toFixed(2)}</FactRow>
                  </>
                )}
                {user.mentorProfile && (
                  <>
                    <FactRow icon={<BuildingIcon />}>{user.mentorProfile.university}</FactRow>
                    <FactRow icon={<CapIcon />}>{user.mentorProfile.major}</FactRow>
                    <FactRow icon={<PinIcon />}>{user.mentorProfile.country}</FactRow>
                    <FactRow icon={<CalendarIcon />}>Class of {user.mentorProfile.graduationYear}</FactRow>
                  </>
                )}
              </div>

              {profile?.bio && <p className="mt-3.5 text-body-sm leading-relaxed text-ink">{profile.bio}</p>}

              {(user.studentProfile?.targetUniversities.length || user.studentProfile?.achievements.length || user.mentorProfile?.acceptedUniversities.length) ? (
                <div className="mt-4 space-y-3 border-t border-line pt-3.5">
                  {user.studentProfile && (
                    <>
                      <TagCloud label="Target universities" items={user.studentProfile.targetUniversities} />
                      <TagCloud label="Achievements" items={user.studentProfile.achievements} />
                    </>
                  )}
                  {user.mentorProfile && <TagCloud label="Accepted universities" items={user.mentorProfile.acceptedUniversities} />}
                </div>
              ) : null}
            </div>
          )}

          {error && <p className="mt-4 text-body-sm text-red-600">{error}</p>}

          <div className="mt-4 flex items-center gap-3">
            {user.connectionStatus !== "SELF" && !reportSubmitted && (
              <button
                type="button"
                onClick={() => setReportOpen((prev) => !prev)}
                className="focus-ring rounded text-caption font-medium text-ink-tertiary underline-offset-2 hover:text-red-600 hover:underline"
              >
                Report this account
              </button>
            )}
            {reportSubmitted && <p className="text-caption font-medium text-emerald-600">Report submitted. Thank you.</p>}
          </div>

          {reportOpen && (
            <div className="mt-3 rounded-2xl border border-line bg-page-subtle p-4">
              <label htmlFor="report-reason" className="text-caption font-semibold uppercase tracking-wide text-ink-secondary">
                Reason
              </label>
              <select
                id="report-reason"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as (typeof REPORT_REASONS)[number]["value"])}
                className="input-app mt-1"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
              <label htmlFor="report-details" className="mt-3 block text-caption font-semibold uppercase tracking-wide text-ink-secondary">
                Details (optional)
              </label>
              <textarea
                id="report-details"
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                maxLength={1000}
                rows={3}
                className="input-app mt-1"
                placeholder="Add any context that will help our team review this report."
              />
              {reportError && <p className="mt-2 text-body-sm text-red-600">{reportError}</p>}
              <div className="mt-3 flex gap-2">
                <Button onClick={submitReport} loading={reportSubmitting} variant="danger">
                  Submit report
                </Button>
                <Button variant="secondary" onClick={() => setReportOpen(false)} disabled={reportSubmitting}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Posts */}
      <div className="card-app-section !p-0">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <h2 className="text-title-sm font-bold text-ink">
            Posts <span className="text-body-sm font-normal text-ink-secondary">({user._count.posts})</span>
          </h2>
        </div>
        <div className="p-5 sm:p-6">
          {user.posts.length === 0 ? (
            <StateMessage variant="empty" title="No posts yet" description="This user hasn't shared any posts." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {user.posts.map((post) => (
                <Link
                  key={post.id}
                  href={`/post/${post.id}`}
                  className="focus-ring group block overflow-hidden rounded-2xl border border-line bg-page transition duration-normal hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-card-hover"
                >
                  {post.mediaUrls && post.mediaUrls.length > 0 && (
                    <div className="relative h-44 w-full overflow-hidden bg-page-subtle">
                      {/\.(mp4|webm|mov)$/i.test(post.mediaUrls[0]) ? (
                        <video src={post.mediaUrls[0]} className="h-full w-full object-cover" muted />
                      ) : (
                        <Image
                          src={post.mediaUrls[0]}
                          alt={post.title}
                          fill
                          className="object-cover transition duration-normal group-hover:scale-105"
                          sizes="(max-width: 768px) 100vw, 50vw"
                          unoptimized
                        />
                      )}
                    </div>
                  )}
                  <div className="p-4">
                    <h3 className="line-clamp-2 font-semibold text-ink transition-colors duration-normal group-hover:text-brand-600">
                      {post.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-3 text-body-sm text-ink-secondary">{post.body}</p>
                    <div className="mt-3 flex items-center justify-between text-caption text-ink-secondary">
                      <div className="flex items-center gap-2">
                        {post.channel && <span className="chip-app min-h-0 px-2 py-0.5">/{post.channel.slug}</span>}
                        <span>{new Date(post.createdAt).toLocaleDateString()}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="flex items-center gap-1">
                          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                          </svg>
                          {post.upvotes}
                        </span>
                        <span className="flex items-center gap-1">
                          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                          </svg>
                          {post.commentCount}
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
