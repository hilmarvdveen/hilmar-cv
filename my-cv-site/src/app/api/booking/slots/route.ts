import { NextRequest, NextResponse } from "next/server";
import {
  getGraphCredentials,
  getAccessToken,
  getGraphClient,
  generateTimeSlots,
  fetchDayEvents,
  isBookingWeekend,
  slotRefusal,
  BOOKING_TIMEZONE,
} from "@/lib/graph";
import { publicErrorResponse, enforceRateLimit } from "@/lib/security";

export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const limited = enforceRateLimit(request, "read");
    if (limited) return limited;

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");

    if (!date) {
      return publicErrorResponse("invalidRequest");
    }

    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) {
      return publicErrorResponse("invalidRequest");
    }

    const selectedDate = new Date(date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (isNaN(selectedDate.getTime()) || selectedDate < today) {
      return publicErrorResponse("invalidRequest");
    }

    const credentials = getGraphCredentials();
    if (!credentials) {
      console.error("Missing required environment variables for calendar service");
      return publicErrorResponse("unavailable");
    }

    const accessToken = await getAccessToken(credentials);
    const client = getGraphClient(accessToken);
    const { smtpUser } = credentials;

    const events = await fetchDayEvents(client, smtpUser, date);
    const now = Date.now();
    const availableSlots = isBookingWeekend(date)
      ? []
      : generateTimeSlots(date).filter((iso) => slotRefusal(new Date(iso), events, now) === null);

    const formattedSlots = availableSlots.map((slot) => ({
      value: slot,
      label: new Date(slot).toLocaleTimeString("nl-NL", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: BOOKING_TIMEZONE,
      }),
    }));

    return NextResponse.json({
      slots: formattedSlots,
      date,
      totalAvailable: formattedSlots.length,
    });
  } catch (error: unknown) {
    console.error("Slots API error:", error);
    return publicErrorResponse("unavailable");
  }
}
