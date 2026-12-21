import { NextRequest, NextResponse } from "next/server";
import {
  enforceRateLimit,
  getClientIp,
  isAllowedOrigin,
  rejectAutomatedSubmission,
  publicErrorResponse,
  readJsonObject,
  tooManyRequestsResponse,
  validateFields,
} from "@/lib/security";
import {
  FIT_LIMITS,
  FitAgentRateLimitError,
  FitAgentRefusalError,
  getFitAgentConfiguration,
  isFitReport,
  sanitizeFitReport,
  sanitizeSessionId,
  agentBudget,
  startFitJob,
  fitCheckPausedResponse,
} from "@/lib/fit";
import { FIT_JOB_START_BUDGET_MILLISECONDS } from "@/lib/fit/job";
import { getTurnstileConfiguration, verifyTurnstileToken } from "@/lib/fit/turnstile";

export const runtime = "nodejs";
export const maxDuration = 60;

type FitRequestBody = {
  vacancy: string;
  locale: string;
  company_website?: string;
  formStartedAt?: number;
  turnstileToken?: string;
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  const paused = fitCheckPausedResponse();
  if (paused) return paused;

  try {
    if (!isAllowedOrigin(request)) {
      return publicErrorResponse("forbidden");
    }

    const limited = enforceRateLimit(request, "fit");
    if (limited) return limited;

    const body = (await readJsonObject(request)) as Partial<FitRequestBody> | null;
    if (!body) return publicErrorResponse("invalidRequest");

    const automated = rejectAutomatedSubmission("fit", body as Record<string, unknown>, Date.now());
    if (automated) return automated;

    const validation = validateFields({
      vacancy: {
        value: body.vacancy,
        required: true,
        maxLength: FIT_LIMITS.vacancyMaximum,
      },
    });
    if (!validation.ok) {
      return publicErrorResponse("invalidRequest");
    }

    const vacancy = (body.vacancy as string).trim();
    if (vacancy.length < FIT_LIMITS.vacancyMinimum) {
      return NextResponse.json({ reason: "tooShort" }, { status: 422 });
    }

    const turnstile = getTurnstileConfiguration();
    if (
      turnstile &&
      !(await verifyTurnstileToken(turnstile, {
        token: body.turnstileToken,
        clientAddress: getClientIp(request),
      }))
    ) {
      return publicErrorResponse("forbidden");
    }

    const configuration = getFitAgentConfiguration();
    if (!configuration) {
      console.error("Missing required fit agent environment variables");
      return publicErrorResponse("unavailable");
    }

    const job = await startFitJob(agentBudget(configuration, FIT_JOB_START_BUDGET_MILLISECONDS), {
      vacancy,
      locale: body.locale === "en" ? "en" : "nl",
      clientAddress: getClientIp(request),
    });

    if (job.started) {
      return NextResponse.json({ jobId: job.jobId }, { status: 202 });
    }

    if (!isFitReport(job.answer?.report)) {
      throw new Error("The fit agent returned a report in an unexpected shape");
    }

    return NextResponse.json({
      report: sanitizeFitReport(job.answer.report),
      sessionId: sanitizeSessionId(job.answer.sessionId),
    });
  } catch (error: unknown) {
    if (error instanceof FitAgentRateLimitError) {
      return tooManyRequestsResponse(error.retryAfterSeconds);
    }
    if (error instanceof FitAgentRefusalError) {
      return NextResponse.json({ reason: error.reason }, { status: 422 });
    }
    console.error("Fit check failed");
    return publicErrorResponse("unavailable");
  }
}
