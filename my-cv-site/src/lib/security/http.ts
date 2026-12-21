import { NextResponse } from "next/server";
import { automatedSignal } from "./honeypot";

const PUBLIC_ERRORS = {
  invalidRequest: { status: 400, error: "Invalid request" },
  forbidden: { status: 403, error: "Forbidden" },
  notFound: { status: 404, error: "Not found" },
  unavailable: { status: 500, error: "Service unavailable" },
} as const;

export type PublicErrorKind = keyof typeof PUBLIC_ERRORS;
export type PublicErrorReason = "notBookable";

export function publicErrorResponse(kind: PublicErrorKind, reason?: PublicErrorReason): NextResponse {
  const { status, error } = PUBLIC_ERRORS[kind];
  return NextResponse.json(reason ? { error, reason } : { error }, { status });
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  return body as Record<string, unknown>;
}

export function rejectAutomatedSubmission(
  route: string,
  body: Record<string, unknown>,
  now: number
): NextResponse | null {
  const signal = automatedSignal(body, now);
  if (signal === null) return null;
  console.warn(`Automated submission rejected: route=${route} signal=${signal}`);
  return NextResponse.json({ reason: "looksAutomated" }, { status: 422 });
}
