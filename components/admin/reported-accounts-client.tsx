"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type ReportStatus = "PENDING" | "RESOLVED" | "DISMISSED";

type Report = {
  id: string;
  reason: string;
  details: string | null;
  status: ReportStatus;
  createdAt: string;
  reporter: { id: string; email: string };
  reportedUser: {
    id: string;
    email: string;
    isActive: boolean;
    studentProfile: { fullName: string } | null;
    mentorProfile: { fullName: string } | null;
  } | null;
  reportedPost: { id: string; title: string; authorId: string } | null;
  resolvedBy: { id: string; email: string } | null;
};

const TABS: { label: string; status: ReportStatus }[] = [
  { label: "Pending", status: "PENDING" },
  { label: "Resolved", status: "RESOLVED" },
  { label: "Dismissed", status: "DISMISSED" }
];

export function ReportedAccountsClient({ initialPendingCount }: { initialPendingCount: number }) {
  const [status, setStatus] = useState<ReportStatus>("PENDING");
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actioningId, setActioningId] = useState<string | null>(null);

  const load = useCallback(async (nextStatus: ReportStatus) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/reported-accounts?status=${nextStatus}`);
      const data = (await res.json()) as { reports?: Report[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to load reports");
      setReports(data.reports ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(status);
  }, [status, load]);

  async function resolveReport(reportId: string, action: "RESOLVE" | "DISMISS") {
    setActioningId(reportId);
    setError(null);
    try {
      const res = await fetch("/api/admin/reported-accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportId, action })
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to update report");
      setReports((prev) => prev.filter((r) => r.id !== reportId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update report");
    } finally {
      setActioningId(null);
    }
  }

  async function deactivateUser(userId: string) {
    setActioningId(userId);
    setError(null);
    try {
      const res = await fetch("/api/admin/users/remove", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId })
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to deactivate user");
      setReports((prev) =>
        prev.map((r) =>
          r.reportedUser?.id === userId && r.reportedUser
            ? { ...r, reportedUser: { ...r.reportedUser, isActive: false } }
            : r
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to deactivate user");
    } finally {
      setActioningId(null);
    }
  }

  function targetLabel(report: Report) {
    if (report.reportedUser) {
      const name =
        report.reportedUser.studentProfile?.fullName ||
        report.reportedUser.mentorProfile?.fullName ||
        report.reportedUser.email;
      return `User: ${name}${report.reportedUser.isActive ? "" : " (deactivated)"}`;
    }
    if (report.reportedPost) {
      return `Post: ${report.reportedPost.title}`;
    }
    return "Unknown target";
  }

  return (
    <div className="page-content space-y-6">
      <div className="card-app p-4">
        <h2 className="text-title-sm font-semibold text-slate-900">Pending reports</h2>
        <p className="mt-1 text-body-sm text-slate-600">{initialPendingCount} awaiting review</p>
      </div>

      <div className="flex gap-2" role="tablist" aria-label="Report status">
        {TABS.map((tab) => (
          <button
            key={tab.status}
            role="tab"
            aria-selected={status === tab.status}
            onClick={() => setStatus(tab.status)}
            className={`focus-ring min-h-[40px] rounded-full border px-4 py-1.5 text-body-sm font-medium transition ${
              status === tab.status
                ? "border-brand-600 bg-brand-500 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && <p className="text-body-sm text-red-600">{error}</p>}

      <div className="card-app p-0">
        {loading ? (
          <p className="p-6 text-body-sm text-slate-600">Loading…</p>
        ) : reports.length === 0 ? (
          <p className="p-6 text-body-sm text-slate-600">No {status.toLowerCase()} reports.</p>
        ) : (
          <ul className="divide-y divide-slate-100" role="list">
            {reports.map((report) => (
              <li key={report.id} className="p-4 sm:p-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-body-sm font-semibold text-slate-900">{targetLabel(report)}</p>
                    <p className="mt-1 text-caption text-slate-500">
                      Reported by {report.reporter.email} · {report.reason.replace(/_/g, " ")} ·{" "}
                      {new Date(report.createdAt).toLocaleString()}
                    </p>
                    {report.details && <p className="mt-2 text-body-sm text-slate-700">{report.details}</p>}
                    {report.resolvedBy && (
                      <p className="mt-1 text-caption text-slate-500">Reviewed by {report.resolvedBy.email}</p>
                    )}
                  </div>
                  {status === "PENDING" && (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {report.reportedUser?.isActive && (
                        <Button
                          variant="danger"
                          disabled={actioningId === report.reportedUser.id}
                          onClick={() => deactivateUser(report.reportedUser!.id)}
                        >
                          Deactivate user
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        disabled={actioningId === report.id}
                        onClick={() => resolveReport(report.id, "DISMISS")}
                      >
                        Dismiss
                      </Button>
                      <Button
                        disabled={actioningId === report.id}
                        onClick={() => resolveReport(report.id, "RESOLVE")}
                      >
                        Resolve
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
