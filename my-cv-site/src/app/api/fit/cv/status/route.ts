import { NextRequest, NextResponse } from "next/server";
import {
  enforceRateLimit,
  getClientIp,
  isAllowedOrigin,
  publicErrorResponse,
  tooManyRequestsResponse,
} from "@/lib/security";
import {
  CV_STATUS_BUDGET_MILLISECONDS,
  FitAgentRateLimitError,
  agentBudget,
  getFitAgentConfiguration,
  requestTailoredCvStatus,
  fitCheckPausedResponse,
} from "@/lib/fit";
import { getFitLinkSecret, readSignedFitRequest } from "@/lib/fit/resultLink";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const paused = fitCheckPausedResponse();
  if (paused) return paused;

  try {
    if (!isAllowedOrigin(request)) {
      return publicErrorResponse("forbidden");
    }

    const limited = enforceRateLimit(request, "read");
    if (limited) return limited;

    const parameters = request.nextUrl.searchParams;
    const linkSecret = getFitLinkSecret();
    const configuration = getFitAgentConfiguration();
    if (!linkSecret || !configuration) {
      console.error("Missing required environment variables for the tailored CV status");
      return publicErrorResponse("unavailable");
    }

    const signed = readSignedFitRequest(
      parameters.get("session"),
      parameters.get("key"),
      parameters.get("locale"),
      linkSecret
    );
    if (signed.status === "invalidSession") {
      return publicErrorResponse("invalidRequest");
    }
    if (signed.status === "invalidKey") {
      return publicErrorResponse("forbidden");
    }

    const status = await requestTailoredCvStatus(
      agentBudget(configuration, CV_STATUS_BUDGET_MILLISECONDS),
      {
        sessionId: signed.sessionId,
        locale: signed.locale,
        clientAddress: getClientIp(request),
      }
    );

    return NextResponse.json(status);
  } catch (error: unknown) {
    if (error instanceof FitAgentRateLimitError) {
      return tooManyRequestsResponse(error.retryAfterSeconds);
    }
    console.error("The tailored CV status did not come through");
    return publicErrorResponse("unavailable");
  }
}
