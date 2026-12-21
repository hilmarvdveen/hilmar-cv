import { NextResponse } from "next/server";

export function isFitCheckEnabled(): boolean {
  return process.env.FIT_CHECK_ENABLED === "true";
}

export function fitCheckPausedResponse(): NextResponse | null {
  if (isFitCheckEnabled()) return null;
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}
