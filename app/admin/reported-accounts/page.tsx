import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ReportedAccountsClient } from "@/components/admin/reported-accounts-client";

export const dynamic = "force-dynamic";

export default async function ReportedAccountsPage() {
  await requireRole(["ADMIN"]);

  const pendingCount = await prisma.report.count({ where: { status: "PENDING" } });

  return (
    <section className="page-content route-shell route-admin" aria-labelledby="reported-accounts-title">
      <div className="page-header route-hero">
        <span className="route-badge">Trust &amp; safety</span>
        <h1 id="reported-accounts-title" className="page-title">
          Reported accounts &amp; posts
        </h1>
        <p className="page-description">Review reports filed by users and resolve or dismiss them.</p>
        <Link
          href="/admin"
          className="focus-ring mt-3 inline-flex min-h-[44px] items-center rounded-input border border-slate-200 bg-white px-4 py-2 text-body-sm font-medium text-slate-800 transition hover:bg-slate-50"
        >
          Back to admin
        </Link>
      </div>
      <ReportedAccountsClient initialPendingCount={pendingCount} />
    </section>
  );
}
