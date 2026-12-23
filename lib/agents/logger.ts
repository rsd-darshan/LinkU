/** Structured logger for the AI agent worker — mirrors lib/conitibi-ai/logger.ts's shape. */

type LogLevel = "debug" | "info" | "warn" | "error";

function serialize(obj: unknown): Record<string, unknown> {
  if (obj == null) return {};
  if (typeof obj !== "object") return { value: obj };
  if (obj instanceof Error) {
    return {
      message: obj.message,
      name: obj.name,
      ...(process.env.NODE_ENV === "development" && { stack: obj.stack }),
    };
  }
  return obj as Record<string, unknown>;
}

function log(level: LogLevel, message: string, meta?: unknown) {
  const output = `[agents][${level}] ${message}${meta != null ? ` ${JSON.stringify(serialize(meta))}` : ""}\n`;
  if (level === "error" || level === "warn") {
    process.stderr.write(output);
  } else {
    process.stdout.write(output);
  }
}

export const agentsLogger = {
  debug: (message: string, meta?: unknown) => log("debug", message, meta),
  info: (message: string, meta?: unknown) => log("info", message, meta),
  warn: (message: string, meta?: unknown) => log("warn", message, meta),
  error: (message: string, meta?: unknown) => log("error", message, meta),
};
