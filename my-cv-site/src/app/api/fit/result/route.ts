import { NextRequest, NextResponse } from "next/server";
import {
  enforceRateLimit,
  getClientIp,
  isAllowedOrigin,
  publicErrorResponse,
  tooManyRequestsResponse,
} from "@/lib/security";
import {
  FitAgentRateLimitError,
  getFitAgentConfiguration,
  requestStoredFitResult,
  sanitizeSessionId,
  fitCheckPausedResponse,
} from "@/lib/fit";
import { getFitLinkSecret, verifySession } from "@/lib/fit/resultLink";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const paused = fitCheckPausedResponse();
  if (paused) return paused;

  try {
    if (!isAllowedOrigin(request)) {
      return publicErrorResponse("forbidden");
    }

    const limited = enforceRateLimit(request, "read");
    if (limited) return limited;

    const sessionId = sanitizeSessionId(request.nextUrl.searchParams.get("session"));
    const key = request.nextUrl.searchParams.get("key") ?? "";
    if (!sessionId) {
      return publicErrorResponse("invalidRequest");
    }

    const linkSecret = getFitLinkSecret();
    const configuration = getFitAgentConfiguration();
    if (!linkSecret || !configuration) {
      console.error("Missing required environment variables for the stored fit result");
      return publicErrorResponse("unavailable");
    }

    if (!verifySession(sessionId, key, linkSecret)) {
      return publicErrorResponse("forbidden");
    }

    const stored = await requestStoredFitResult(configuration, {
      sessionId,
      clientAddress: getClientIp(request),
    });

    if (!stored) {
      return publicErrorResponse("notFound");
    }

    return NextResponse.json({
      report: stored.report,
      locale: stored.locale,
      title: stored.title,
      createdAt: stored.createdAt,
      hasCv: stored.hasCv,
    });
  } catch (error: unknown) {
    if (error instanceof FitAgentRateLimitError) {
      return tooManyRequestsResponse(error.retryAfterSeconds);
    }
    console.error("Reopening a fit result failed");
    return publicErrorResponse("unavailable");
  }
}
