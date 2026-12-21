import type { NextResponse } from "next/server";
import { publicErrorResponse } from "@/lib/security";

export function isFitCheckEnabled(): boolean {
  return process.env.FIT_CHECK_ENABLED === "true";
}

export function fitCheckPausedResponse(): NextResponse | null {
  if (isFitCheckEnabled()) return null;
  return publicErrorResponse("notFound");
}
