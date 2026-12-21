import { NextRequest, NextResponse } from "next/server";
import { getGraphCredentials, getAccessToken, getGraphClient, sendMail } from "@/lib/graph";
import { renderContactConfirmationEmail, type EmailLocale } from "@/lib/email";
import {
  isAllowedOrigin,
  enforceRateLimit,
  rejectAutomatedSubmission,
  validateFields,
  validateStringArray,
  publicErrorResponse,
  readJsonObject,
  escapeHtml,
  LIMITS,
} from "@/lib/security";

export const runtime = "nodejs";

const NOT_PROVIDED = "Niet opgegeven";

type ContactFormRequest = {
  name: string;
  email: string;
  message: string;
  company?: string;
  start?: string;
  interests?: string[];
  locale?: string;
  company_website?: string;
  formStartedAt?: number;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    if (!isAllowedOrigin(request)) {
      return publicErrorResponse("forbidden");
    }

    const limited = enforceRateLimit(request, "email");
    if (limited) return limited;

    const body = (await readJsonObject(request)) as Partial<ContactFormRequest> | null;
    if (!body) return publicErrorResponse("invalidRequest");
    const { name, email, message, company, start, interests } = body;
    const locale: EmailLocale = body.locale === "nl" ? "nl" : "en";

    const automated = rejectAutomatedSubmission("contact", body as Record<string, unknown>, Date.now());
    if (automated) return automated;

    const validation = validateFields({
      name: { value: name, required: true, maxLength: LIMITS.name },
      email: { value: email, required: true, email: true },
      message: { value: message, required: true, maxLength: LIMITS.message },
      company: { value: company, maxLength: LIMITS.name },
      start: { value: start, maxLength: LIMITS.start },
    });
    if (!validation.ok) {
      return publicErrorResponse("invalidRequest");
    }
    const interestsCheck = validateStringArray(interests);
    if (!interestsCheck.ok) {
      return publicErrorResponse("invalidRequest");
    }

    const credentials = getGraphCredentials();
    if (!credentials) {
      console.error("Missing required Microsoft Graph environment variables");
      return publicErrorResponse("unavailable");
    }

    const accessToken = await getAccessToken(credentials);
    const client = getGraphClient(accessToken);
    const { smtpUser } = credentials;

    const safeName = name as string;
    const safeEmail = email as string;
    const safeMessage = message as string;
    const safeCompany = company ? escapeHtml(company) : NOT_PROVIDED;
    const safeStart = start ? escapeHtml(start) : NOT_PROVIDED;

    const interestText = interests?.length
      ? `\n\nInteressen:\n- ${interests.join("\n- ")}`
      : "";

    const notificationBody = `Nieuw contactformulier bericht:

Afzender: ${safeName}
Email: ${safeEmail}
Bedrijf: ${safeCompany}
Startdatum: ${safeStart}

Bericht:
${safeMessage}${interestText}

---
Dit bericht is verzonden via het contactformulier op hilmarvanderveen.com
Tijdstempel: ${new Date().toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam" })}`;

    await sendMail(client, smtpUser, {
      to: smtpUser,
      toName: "Hilmar van der Veen",
      subject: `Nieuw bericht van ${safeName}`,
      body: notificationBody,
      isHtml: false,
      replyTo: safeEmail,
      replyToName: safeName,
    });

    const confirmation = renderContactConfirmationEmail({ locale, name: safeName });

    await sendMail(client, smtpUser, {
      to: safeEmail,
      toName: safeName,
      subject: confirmation.subject,
      body: confirmation.html,
      isHtml: true,
    }).catch(() => console.error("Contact message received, confirmation mail not sent"));

    console.log("Contact form submitted");

    return NextResponse.json({ success: true, message: "Message sent successfully" });
  } catch (error: unknown) {
    console.error("Contact form submission failed:", error);
    return publicErrorResponse("unavailable");
  }
}
