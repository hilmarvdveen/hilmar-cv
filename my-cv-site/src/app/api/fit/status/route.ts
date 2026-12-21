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
  agentBudget,
  getFitAgentConfiguration,
  requestFitJobStatus,
  fitCheckPausedResponse,
} from "@/lib/fit";
import { FIT_JOB_STATUS_BUDGET_MILLISECONDS, sanitizeJobId } from "@/lib/fit/job";

export const runtime = "nodejs";
export const maxDuration = 15;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const paused = fitCheckPausedResponse();
  if (paused) return paused;

  try {
    if (!isAllowedOrigin(request)) {
      return publicErrorResponse("forbidden");
    }

    const limited = enforceRateLimit(request, "fitStatus");
    if (limited) return limited;

    const jobId = sanitizeJobId(request.nextUrl.searchParams.get("job"));
    if (jobId === "") {
      return publicErrorResponse("invalidRequest");
    }

    const configuration = getFitAgentConfiguration();
    if (!configuration) {
      console.error("Missing required fit agent environment variables");
      return publicErrorResponse("unavailable");
    }

    const status = await requestFitJobStatus(
      agentBudget(configuration, FIT_JOB_STATUS_BUDGET_MILLISECONDS),
      { jobId, clientAddress: getClientIp(request) }
    );

    return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
  } catch (error: unknown) {
    if (error instanceof FitAgentRateLimitError) {
      return tooManyRequestsResponse(error.retryAfterSeconds);
    }
    console.error("The fit job status did not come through");
    return publicErrorResponse("unavailable");
  }
}
