import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

const CLERK_API = "https://api.clerk.com/v1/users";
const PROGRESS_DIR = path.join(process.cwd(), "scripts", "seed-community", ".progress");
const PROGRESS_FILE = path.join(PROGRESS_DIR, "clerk-created.jsonl");
export const SYNTHETIC_PASSWORD = process.env.SEED_ACCOUNT_PASSWORD ?? "";
// Clerk's email format validator rejects the .test TLD (reserved-for-testing TLDs
// aren't accepted even though they're never meant to receive real mail). Backend-created
// users are auto-marked verified, so no mail is ever actually sent to this domain —
// using a normal-looking TLD is just to satisfy format validation, not deliverability.
export const SYNTHETIC_EMAIL_DOMAIN = "conitibi-synthetic-demo.com";

export type ClerkCreated = { index: number; email: string; username: string; clerkId: string };

function ensureProgressFile() {
  if (!existsSync(PROGRESS_DIR)) mkdirSync(PROGRESS_DIR, { recursive: true });
  if (!existsSync(PROGRESS_FILE)) appendFileSync(PROGRESS_FILE, "");
}

export function loadProgress(): Map<number, ClerkCreated> {
  ensureProgressFile();
  const map = new Map<number, ClerkCreated>();
  const raw = readFileSync(PROGRESS_FILE, "utf8");
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line) as ClerkCreated;
      map.set(row.index, row);
    } catch {
      // skip malformed line
    }
  }
  return map;
}

function appendProgress(row: ClerkCreated) {
  appendFileSync(PROGRESS_FILE, `${JSON.stringify(row)}\n`);
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Creates one Clerk user via the Backend API, with retry/backoff on 429 and 5xx.
 * skip_password_checks lets us set a known, shared password so the caller can
 * actually log in as any synthetic account afterward.
 */
async function createClerkUser(
  secretKey: string,
  email: string,
  username: string,
  firstName: string,
  lastName: string
): Promise<string> {
  if (!SYNTHETIC_PASSWORD) throw new Error("SEED_ACCOUNT_PASSWORD env var required");

  const body = JSON.stringify({
    email_address: [email],
    username,
    password: SYNTHETIC_PASSWORD,
    skip_password_checks: true,
    first_name: firstName,
    last_name: lastName
  });

  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(CLERK_API, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json"
      },
      body
    });
    if (res.ok) {
      const data = (await res.json()) as { id: string };
      return data.id;
    }
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("retry-after")) || 1;
      await sleep((retryAfter + 0.2) * 1000);
      continue;
    }
    if (res.status >= 500) {
      await sleep(500 * (attempt + 1));
      continue;
    }
    const text = await res.text();
    throw new Error(`Clerk create user failed (${res.status}): ${text.slice(0, 300)}`);
  }
  throw new Error("Clerk create user failed after retries");
}

export type PersonaSeed = { index: number; firstName: string; lastName: string };

/**
 * Bulk-creates Clerk users at a safe rate (dev instance limit: 100 req/10s = 10/s for
 * the Create User endpoint). Resumable: already-created indices (from a previous run
 * that crashed or was interrupted) are skipped, read from a local progress log.
 */
export async function bulkCreateClerkUsers(
  secretKey: string,
  personas: PersonaSeed[],
  onProgress: (done: number, total: number) => void
): Promise<Map<number, ClerkCreated>> {
  const existing = loadProgress();
  const total = personas.length;
  let done = existing.size;
  onProgress(done, total);

  const CONCURRENCY = 8; // stays under 10 req/s with room for latency
  const WINDOW_MS = 1000;

  const remaining = personas.filter((p) => !existing.has(p.index));

  for (let i = 0; i < remaining.length; i += CONCURRENCY) {
    const batch = remaining.slice(i, i + CONCURRENCY);
    const started = Date.now();

    const results = await Promise.allSettled(
      batch.map(async (p) => {
        const email = `${p.firstName.toLowerCase()}.${p.lastName.toLowerCase()}${p.index}@${SYNTHETIC_EMAIL_DOMAIN}`;
        const username = `${p.firstName.toLowerCase()}${p.lastName.toLowerCase()}${p.index}`
          .replace(/[^a-z0-9]/g, "")
          .slice(0, 30);
        const clerkId = await createClerkUser(secretKey, email, username, p.firstName, p.lastName);
        const row: ClerkCreated = { index: p.index, email, username, clerkId };
        appendProgress(row);
        existing.set(p.index, row);
        return row;
      })
    );

    for (const r of results) {
      if (r.status === "fulfilled") done += 1;
      else process.stderr.write(`Clerk create failed: ${String(r.reason).slice(0, 200)}\n`);
    }
    onProgress(done, total);

    const elapsed = Date.now() - started;
    if (elapsed < WINDOW_MS) await sleep(WINDOW_MS - elapsed);
  }

  return existing;
}
