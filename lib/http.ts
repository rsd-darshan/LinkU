import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { logger } from "@/lib/logger";

async function getRequestId(): Promise<string | undefined> {
  try {
    return (await headers()).get("x-request-id") ?? undefined;
  } catch {
    return undefined;
  }
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function badRequest(message: string, code?: string) {
  const body: { error: string; code?: string } = { error: message };
  if (code) body.code = code;
  return NextResponse.json(body, { status: 400 });
}

export function unauthorized(message = "Unauthorized") {
  return NextResponse.json({ error: message }, { status: 401 });
}

export function forbidden(message = "Forbidden") {
  return NextResponse.json({ error: message }, { status: 403 });
}

export function notFound(message = "Not found") {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function serverError(message = "Internal Server Error") {
  return NextResponse.json({ error: message }, { status: 500 });
}

export function tooManyRequests(retryAfterSeconds: number, message = "Too many requests") {
  return NextResponse.json(
    { error: message, code: "RATE_LIMITED" },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
  );
}

/**
 * Centralized API error handler. Maps known errors to HTTP responses,
 * logs all errors (structured in production), and never exposes stack or internal details in the response.
 * Reads the request ID stamped by middleware (proxy.ts) so 5xx logs and responses are traceable.
 */
export async function handleApiError(error: unknown): Promise<NextResponse> {
  if (error instanceof ZodError) {
    const message = error.issues.map((e) => e.message).join(", ");
    return badRequest(message, "VALIDATION_ERROR");
  }
  if (error instanceof Error && (error.message === "Unauthorized" || error.message === "Forbidden")) {
    return error.message === "Unauthorized" ? unauthorized() : forbidden();
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return badRequest("This conflicts with an existing record. Please refresh and try again.", "CONFLICT");
  }

  // Log every 5xx-worthy error; never expose stack or internal details in response
  const requestId = await getRequestId();
  logger.error("API error", { requestId, error });
  const response = serverError();
  if (requestId) response.headers.set("x-request-id", requestId);
  return response;
}
