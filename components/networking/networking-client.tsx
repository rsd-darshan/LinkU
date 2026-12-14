"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { StateMessage } from "@/components/ui/state-message";
import { Avatar } from "@/components/ui/avatar";

type StudentRow = {
  user: { id: string; email: string; imageUrl?: string | null; profileSlug?: string | null };
  fullName: string;
  country: string;
  intendedMajor: string;
  targetUniversities: string[];
  bio: string | null;
};

type ConnectionUser = {
  id: string;
  imageUrl?: string | null;
  profileSlug?: string | null;
  studentProfile: { fullName: string; intendedMajor: string; country: string } | null;
  mentorProfile: { fullName: string; major: string; country: string } | null;
};

type ConnectionRow = {
  id: string;
  requesterId: string;
  receiverId: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED";
  requester: ConnectionUser;
  receiver: ConnectionUser;
};

type CurrentUser = {
  id: string;
};

function connectionDisplayName(user: ConnectionUser) {
  return user.studentProfile?.fullName || user.mentorProfile?.fullName || "User";
}

function connectionSubtitle(user: ConnectionUser) {
  if (user.studentProfile) return [user.studentProfile.intendedMajor, user.studentProfile.country].filter(Boolean).join(" · ");
  if (user.mentorProfile) return [user.mentorProfile.major, user.mentorProfile.country].filter(Boolean).join(" · ");
  return "";
}

export function NetworkingClient() {
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [connections, setConnections] = useState<ConnectionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [major, setMajor] = useState("");
  const [country, setCountry] = useState("");
  const [targetUniversity, setTargetUniversity] = useState("");

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (major) params.set("major", major);
    if (country) params.set("country", country);
    if (targetUniversity) params.set("targetUniversity", targetUniversity);
    return params.toString();
  }, [country, major, targetUniversity]);

  async function loadConnections() {
    const response = await fetch("/api/connections");
    const data = (await response.json()) as { connections: ConnectionRow[]; error?: string };
    if (!response.ok) throw new Error(data.error || "Failed to load connections");
    setConnections(data.connections || []);
  }

  async function loadStudents() {
    const response = await fetch(`/api/students/discover${query ? `?${query}` : ""}`);
    const data = (await response.json()) as { students: StudentRow[]; error?: string };
    if (!response.ok) throw new Error(data.error || "Failed to load students");
    setStudents(data.students || []);
  }

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      setError(null);
      try {
        const profileRes = await fetch("/api/profile");
        const profile = (await profileRes.json()) as { user?: CurrentUser; error?: string };
        if (!profileRes.ok || !profile.user) throw new Error(profile.error || "Failed to load current user");
        setCurrentUser(profile.user);
        await Promise.all([loadStudents(), loadConnections()]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load networking data");
      } finally {
        setLoading(false);
      }
    };
    void init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function applyFilters() {
    setError(null);
    try {
      await loadStudents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply filters");
    }
  }

  const connectionMap = useMemo(() => {
    const map = new Map<string, ConnectionRow>();
    connections.forEach((connection) => {
      const otherUserId = connection.requesterId === currentUser?.id ? connection.receiverId : connection.requesterId;
      map.set(otherUserId, connection);
    });
    return map;
  }, [connections, currentUser?.id]);

  const incomingPending = useMemo(
    () =>
      connections.filter(
        (connection) => connection.status === "PENDING" && connection.receiverId === currentUser?.id
      ),
    [connections, currentUser?.id]
  );

  const myConnections = useMemo(
    () => connections.filter((connection) => connection.status === "ACCEPTED"),
    [connections]
  );

  async function sendRequest(receiverId: string) {
    setError(null);
    try {
      const response = await fetch("/api/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receiverId })
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Failed to send request");
      await loadConnections();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send request");
    }
  }

  async function respond(connectionId: string, action: "ACCEPTED" | "DECLINED") {
    setError(null);
    try {
      const response = await fetch("/api/connections/respond", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectionId, action })
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Failed to update request");
      await loadConnections();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update request");
    }
  }

  return (
    <div className="page-content space-y-5">
      {loading ? (
        <div className="space-y-4">
          <div className="card-app-section h-24 animate-pulse bg-page-subtle" />
          <div className="grid gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="card-app-section h-32 animate-pulse bg-page-subtle" />
            ))}
          </div>
        </div>
      ) : null}
      {error && !loading ? <StateMessage variant="error" title="Something went wrong" description={error} /> : null}
      {!loading ? (
        <>
          {/* My connections */}
          <section className="card-app-section" aria-labelledby="my-connections-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="my-connections-heading" className="text-title-sm font-bold text-ink">
                My connections
              </h2>
              <span className="chip-app min-h-0 px-2.5 py-1">{myConnections.length}</span>
            </div>
            {myConnections.length === 0 ? (
              <p className="mt-3 text-body-sm text-ink-secondary">
                No connections yet — send a request to someone below to start building your network.
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {myConnections.map((connection) => {
                  const other = connection.requesterId === currentUser?.id ? connection.receiver : connection.requester;
                  const name = connectionDisplayName(other);
                  return (
                    <div
                      key={connection.id}
                      className="flex items-center gap-3 rounded-2xl border border-line bg-page-subtle p-3"
                    >
                      <Link href={`/profile/${other.profileSlug ?? other.id}`} className="focus-ring shrink-0 rounded-full">
                        <Avatar imageUrl={other.imageUrl} name={name} className="h-11 w-11 text-body-sm" />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/profile/${other.profileSlug ?? other.id}`}
                          className="block truncate text-body-sm font-semibold text-ink hover:text-brand-600"
                        >
                          {name}
                        </Link>
                        <p className="truncate text-caption text-ink-secondary">{connectionSubtitle(other)}</p>
                      </div>
                      <Link href={`/messages?userId=${other.id}`}>
                        <Button type="button" variant="secondary" className="!min-h-0 !px-3 !py-1.5 !text-caption">
                          Message
                        </Button>
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Pending requests */}
          <section className="card-app-section" aria-labelledby="pending-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="pending-heading" className="text-title-sm font-bold text-ink">
                Pending requests
              </h2>
              {incomingPending.length > 0 && (
                <span className="chip-app min-h-0 border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-700">
                  {incomingPending.length} new
                </span>
              )}
            </div>
            <div className="mt-4 space-y-2.5">
              {incomingPending.map((connection) => {
                const name = connectionDisplayName(connection.requester);
                return (
                  <div
                    key={connection.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-page-subtle p-3.5"
                  >
                    <Link href={`/profile/${connection.requester.profileSlug ?? connection.requesterId}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar imageUrl={connection.requester.imageUrl} name={name} className="h-11 w-11 text-body-sm" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink hover:text-brand-600">{name}</p>
                        <p className="truncate text-caption text-ink-secondary">{connectionSubtitle(connection.requester) || "Wants to connect with you"}</p>
                      </div>
                    </Link>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button type="button" onClick={() => void respond(connection.id, "ACCEPTED")}>
                        Accept
                      </Button>
                      <Button type="button" variant="secondary" onClick={() => void respond(connection.id, "DECLINED")}>
                        Decline
                      </Button>
                    </div>
                  </div>
                );
              })}
              {incomingPending.length === 0 ? (
                <p className="text-body-sm text-ink-secondary">No pending requests right now.</p>
              ) : null}
            </div>
          </section>

          {/* Filters */}
          <section className="card-app-section" aria-labelledby="filters-heading">
            <h2 id="filters-heading" className="text-title-sm font-bold text-ink">Find people</h2>
            <p className="mt-1 text-caption text-ink-secondary">Filter by major, country, or target university.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="networking-major" className="mb-1.5 block text-body-sm font-medium text-ink">Major</label>
                <input
                  id="networking-major"
                  className="input-app"
                  placeholder="e.g. Computer Science"
                  value={major}
                  onChange={(e) => setMajor(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="networking-country" className="mb-1.5 block text-body-sm font-medium text-ink">Country</label>
                <input
                  id="networking-country"
                  className="input-app"
                  placeholder="e.g. United States"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="networking-university" className="mb-1.5 block text-body-sm font-medium text-ink">Target university</label>
                <input
                  id="networking-university"
                  className="input-app"
                  placeholder="e.g. MIT"
                  value={targetUniversity}
                  onChange={(e) => setTargetUniversity(e.target.value)}
                />
              </div>
            </div>
            <div className="mt-4">
              <Button type="button" onClick={() => void applyFilters()}>
                Apply filters
              </Button>
            </div>
          </section>

          {/* Discover students */}
          <section className="space-y-4" aria-labelledby="discover-heading">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h2 id="discover-heading" className="text-title-sm font-bold text-ink">Discover students</h2>
              <span className="text-caption text-ink-secondary">
                {students.filter((s) => s.user.id !== currentUser?.id).length} result{students.filter((s) => s.user.id !== currentUser?.id).length !== 1 ? "s" : ""}
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {students
                .filter((student) => student.user.id !== currentUser?.id)
                .map((student) => {
                  const connection = connectionMap.get(student.user.id);
                  const isIncomingPending = connection?.status === "PENDING" && connection.receiverId === currentUser?.id;
                  return (
                    <article key={student.user.id} className="card-app-section flex flex-col">
                      <div className="flex gap-4">
                        <Link href={`/profile/${student.user.profileSlug ?? student.user.id}`} className="focus-ring shrink-0 rounded-full">
                          <Avatar imageUrl={student.user.imageUrl} name={student.fullName} className="h-14 w-14 text-xl" />
                        </Link>
                        <div className="min-w-0 flex-1">
                          <Link href={`/profile/${student.user.profileSlug ?? student.user.id}`} className="text-body font-semibold text-ink hover:text-brand-600 transition">
                            {student.fullName}
                          </Link>
                          <p className="mt-1 text-body-sm text-ink-secondary">
                            {student.intendedMajor} · {student.country}
                          </p>
                          {student.targetUniversities.length > 0 && (
                            <p className="mt-1 text-caption text-ink-secondary line-clamp-1">{student.targetUniversities.join(", ")}</p>
                          )}
                          {student.bio ? (
                            <p className="mt-2 text-body-sm text-ink line-clamp-2">{student.bio}</p>
                          ) : null}
                        </div>
                      </div>
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                        {!connection ? (
                          <Button type="button" onClick={() => void sendRequest(student.user.id)}>
                            Connect
                          </Button>
                        ) : connection.status === "ACCEPTED" ? (
                          <>
                            <span className="chip-app min-h-0 border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-700">
                              <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden /> Connected
                            </span>
                            <Link href={`/messages?userId=${student.user.id}`}>
                              <Button type="button" variant="secondary">Message</Button>
                            </Link>
                          </>
                        ) : isIncomingPending ? (
                          <>
                            <Button type="button" onClick={() => void respond(connection.id, "ACCEPTED")}>
                              Accept
                            </Button>
                            <Button type="button" variant="secondary" onClick={() => void respond(connection.id, "DECLINED")}>
                              Decline
                            </Button>
                          </>
                        ) : connection.status === "DECLINED" ? (
                          <span className="chip-app min-h-0 border-red-200 bg-red-50 px-3.5 py-2 text-red-700">Declined</span>
                        ) : (
                          <span className="chip-app min-h-0 border-amber-200 bg-amber-50 px-3.5 py-2 text-amber-700">Request pending</span>
                        )}
                      </div>
                    </article>
                  );
                })}
            </div>
            {students.filter((student) => student.user.id !== currentUser?.id).length === 0 ? (
              <div className="card-app-section py-12">
                <StateMessage variant="empty" title="No students found" description="Try adjusting your filters or check back later." />
              </div>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
