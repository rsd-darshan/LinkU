import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Health check for load balancers and uptime monitoring.
 * GET /api/health
 * - 200: app and DB are healthy.
 * - 503: DB (or critical dependency) is unavailable.
 * Does not require authentication.
 */
function optionalDependencies() {
  return {
    stripe: Boolean(process.env.STRIPE_SECRET_KEY),
    s3: Boolean(process.env.S3_BUCKET_NAME && process.env.S3_ACCESS_KEY_ID),
    agora: Boolean(process.env.AGORA_APP_ID && process.env.AGORA_APP_CERTIFICATE),
    conitibiAi: Boolean(process.env.OPENROUTER_API_KEY),
  };
}

export async function GET() {
  const timestamp = new Date().toISOString();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      timestamp,
      checks: { database: "ok" },
      optionalDependenciesConfigured: optionalDependencies(),
    });
  } catch {
    return NextResponse.json(
      {
        status: "error",
        message: "Database unavailable",
        timestamp,
        checks: { database: "error" },
        optionalDependenciesConfigured: optionalDependencies(),
      },
      { status: 503 }
    );
  }
}
