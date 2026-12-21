import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BookingForm } from "./BookingForm";
import { BookingFormProvider } from "../context/BookingFormContext";
import {
  formatDayButtonName,
  formatSlotTime,
  firstBookableDay,
  fromDateKey,
  getUpcomingWorkingDays,
} from "@/lib/booking";

const RAW_ARRAYS: Record<string, string[]> = {
  expectations: ["Thirty minutes, technical and concrete."],
  practical: ["KVK 97564303"],
};

vi.mock("next-intl", () => {
  const t = ((key: string, values?: Record<string, unknown>) =>
    values?.time || values?.email ? `${key} ${values.time ?? values.email}` : key) as ((key: string) => string) & {
    raw: (key: string) => unknown;
  };
  t.raw = (key: string) => RAW_ARRAYS[key] ?? [];
  return { useTranslations: () => t, useLocale: () => "en" };
});

const FIRST_DAY = firstBookableDay(new Date());
const SECOND_DAY = getUpcomingWorkingDays(fromDateKey(FIRST_DAY), 2)[1];
const SLOT_ONE = `${FIRST_DAY}T07:00:00.000Z`;
const SLOT_ONE_LABEL = formatSlotTime(SLOT_ONE);
const SLOT_TWO = `${FIRST_DAY}T07:30:00.000Z`;

type JsonBody = Record<string, unknown>;

function jsonResponse(status: number, body: JsonBody) {
  return { ok: status < 400, status, json: async () => body };
}

type FetchOptions = {
  slotsStatus?: number;
  submitStatus?: number;
  submitReason?: string;
};

function installFetch({
  slotsStatus = 200,
  submitStatus = 200,
  submitReason,
}: FetchOptions = {}) {
  let firstSlotIsFree = true;
  const fetchMock = vi.fn(async (input: string) => {
    if (input.startsWith("/api/booking/slots")) {
      if (slotsStatus !== 200) return jsonResponse(slotsStatus, { error: "down" });
      return jsonResponse(200, {
        slots: [
          ...(firstSlotIsFree ? [{ value: SLOT_ONE, label: "09:00" }] : []),
          { value: SLOT_TWO, label: "09:30" },
        ],
      });
    }
    firstSlotIsFree = submitStatus !== 200 && submitStatus !== 409 && !submitReason;
    if (submitStatus !== 200) {
      return jsonResponse(submitStatus, { error: "nope", reason: submitReason });
    }
    return jsonResponse(200, { success: true });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderForm() {
  return render(
    <BookingFormProvider>
      <BookingForm />
    </BookingFormProvider>
  );
}

const nextButton = () => screen.getAllByRole("button", { name: /navigation\.next/ })[0];
const confirmButton = () =>
  screen.getAllByRole("button", { name: /navigation\.confirm/ })[0];

const changeMomentButton = () => screen.getByRole("button", { name: /flow\.confirm\.edit/ });

async function pickFirstSlotAndContinue(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: "09:00" }));
  await user.click(nextButton());
  await screen.findByRole("heading", { name: "flow.steps.details" });
}

async function fillDetails(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/flow\.details\.name/), "Jane Doe");
  await user.type(screen.getByLabelText(/flow\.details\.email/), "jane@example.com");
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("BookingForm: pick a moment", () => {
  it("pre-selects the first working day and shows its times without a click", async () => {
    const fetchMock = installFetch();
    renderForm();
    expect(await screen.findByRole("button", { name: "09:00" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(`/api/booking/slots?date=${FIRST_DAY}`);
    expect(
      screen.getByRole("button", { name: formatDayButtonName(FIRST_DAY, "en"), pressed: true })
    ).toBeInTheDocument();
  });

  it("shows a day seen before straight from the cache, without a second request", async () => {
    const fetchMock = installFetch();
    const user = userEvent.setup();
    renderForm();
    await screen.findByRole("button", { name: "09:00" });

    await user.click(
      screen.getByRole("button", { name: formatDayButtonName(SECOND_DAY, "en") })
    );
    await screen.findByRole("button", {
      name: formatDayButtonName(SECOND_DAY, "en"),
      pressed: true,
    });
    await user.click(
      screen.getByRole("button", { name: formatDayButtonName(FIRST_DAY, "en") })
    );

    expect(await screen.findByRole("button", { name: "09:00" })).toBeInTheDocument();
    const slotRequests = fetchMock.mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.startsWith("/api/booking/slots"));
    expect(slotRequests).toEqual([
      `/api/booking/slots?date=${FIRST_DAY}`,
      `/api/booking/slots?date=${SECOND_DAY}`,
    ]);
  });

  it("asks for a time and focuses the first one when Next is pressed too early", async () => {
    installFetch();
    const user = userEvent.setup();
    renderForm();
    const firstSlot = await screen.findByRole("button", { name: "09:00" });

    await user.click(nextButton());

    expect(screen.getByText("flow.moment.pickTime")).toBeInTheDocument();
    expect(firstSlot).toHaveFocus();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "flow.steps.moment" })).toBeInTheDocument();
  });

  it("moves on once a time is chosen and clears the reminder", async () => {
    installFetch();
    const user = userEvent.setup();
    renderForm();
    await user.click(nextButton());
    await pickFirstSlotAndContinue(user);
    expect(screen.queryByText("flow.moment.pickTime")).not.toBeInTheDocument();
  });

  it("offers a retry when the times fail to load, and recovers", async () => {
    const fetchMock = installFetch({ slotsStatus: 500 });
    const user = userEvent.setup();
    renderForm();
    const retry = await screen.findByRole("button", { name: "flow.moment.retry" });
    expect(screen.getByText("errors.loadSlotsFailed")).toBeInTheDocument();

    fetchMock.mockImplementation(async () =>
      jsonResponse(200, { slots: [{ value: SLOT_ONE, label: "09:00" }] })
    );
    await user.click(retry);
    expect(await screen.findByRole("button", { name: "09:00" })).toBeInTheDocument();
  });

  it("offers direct email and call links when the times fail to load", async () => {
    installFetch({ slotsStatus: 500 });
    renderForm();
    await screen.findByRole("button", { name: "flow.moment.retry" });

    expect(screen.getByRole("link", { name: "errors.emailAction" })).toHaveAttribute(
      "href",
      "mailto:hilmar@hilmarvanderveen.com"
    );
    expect(screen.getByRole("link", { name: "errors.callAction" })).toHaveAttribute(
      "href",
      "tel:+31680149947"
    );
  });
});

describe("BookingForm: Next while the calendar is down", () => {
  it("leads to the retry button and asks for no time", async () => {
    installFetch({ slotsStatus: 500 });
    const user = userEvent.setup();
    renderForm();
    const retry = await screen.findByRole("button", { name: "flow.moment.retry" });

    await user.click(nextButton());

    expect(retry).toHaveFocus();
    expect(screen.queryByText("flow.moment.pickTime")).not.toBeInTheDocument();
  });
});

describe("BookingForm: details with direct feedback", () => {
  it("jumps to the first missing required field and names every error", async () => {
    const fetchMock = installFetch();
    const user = userEvent.setup();
    renderForm();
    await pickFirstSlotAndContinue(user);

    await user.click(confirmButton());
    expect(screen.getByText("flow.details.errors.nameRequired")).toBeInTheDocument();
    expect(screen.getByText("flow.details.errors.emailRequired")).toBeInTheDocument();
    const nameInput = screen.getByLabelText(/flow\.details\.name/);
    expect(nameInput).toHaveFocus();
    expect(nameInput).toHaveAttribute("aria-invalid", "true");

    await user.type(nameInput, "Jane Doe");
    expect(screen.queryByText("flow.details.errors.nameRequired")).not.toBeInTheDocument();
    await user.click(confirmButton());
    expect(screen.getByLabelText(/flow\.details\.email/)).toHaveFocus();

    await user.type(screen.getByLabelText(/flow\.details\.email/), "jane@");
    await user.click(confirmButton());
    expect(screen.getByText("flow.details.errors.emailInvalid")).toBeInTheDocument();
    expect(screen.queryByText(/flow\.confirm\.afterConfirm/)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/flow\.details\.email/), "example.com");
    expect(screen.getByText("flow.confirm.afterConfirm jane@example.com")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/booking")).toBe(false);
  });
});

describe("BookingForm: confirm", () => {
  it("posts the chosen slot and shows the success screen", async () => {
    const fetchMock = installFetch();
    const user = userEvent.setup();
    renderForm();
    await pickFirstSlotAndContinue(user);
    await fillDetails(user);

    await user.click(confirmButton());

    expect(await screen.findByRole("heading", { name: "success.title" })).toBeInTheDocument();
    const submitCall = fetchMock.mock.calls.find(([url]) => url === "/api/booking");
    expect(submitCall).toBeDefined();
    const body = JSON.parse((submitCall![1] as RequestInit).body as string);
    expect(body).toMatchObject({
      name: "Jane Doe",
      email: "jane@example.com",
      date: SLOT_ONE,
      company: "",
      topic: "",
      locale: "en",
    });
    expect(localStorage.getItem("hilmar-booking-form-state")).toBeNull();
  });

  it("shows the rate-limit message on a 429 and keeps the details", async () => {
    installFetch({ submitStatus: 429 });
    const user = userEvent.setup();
    renderForm();
    await pickFirstSlotAndContinue(user);
    await fillDetails(user);

    await user.click(confirmButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("errors.tooManyRequests");
    expect(screen.getByLabelText(/flow\.details\.name/)).toHaveValue("Jane Doe");
  });

  it("keeps the booked time on the success screen and moves focus to its heading", async () => {
    installFetch();
    const user = userEvent.setup();
    renderForm();
    await pickFirstSlotAndContinue(user);
    await fillDetails(user);

    await user.click(confirmButton());

    expect(await screen.findByRole("heading", { name: "success.title" })).toHaveFocus();
    expect(screen.getByText(new RegExp(`, ${SLOT_ONE_LABEL}$`))).toBeInTheDocument();
  });

  it("offers the day without the booked time when another call is planned", async () => {
    installFetch();
    const user = userEvent.setup();
    renderForm();
    await pickFirstSlotAndContinue(user);
    await fillDetails(user);
    await user.click(confirmButton());

    await user.click(await screen.findByRole("button", { name: "success.another" }));

    expect(await screen.findByRole("button", { name: "09:30" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "09:00" })).not.toBeInTheDocument();
  });

  it.each([
    { submitStatus: 409, submitReason: "slotTaken", message: "errors.slotTaken" },
    { submitStatus: 400, submitReason: "notBookable", message: "errors.notBookable" },
  ])(
    "returns to fresh times with the reason and the details kept on $submitReason",
    async ({ submitStatus, submitReason, message }) => {
      installFetch({ submitStatus, submitReason });
      const user = userEvent.setup();
      renderForm();
      await pickFirstSlotAndContinue(user);
      await fillDetails(user);

      await user.click(confirmButton());

      expect(await screen.findByRole("heading", { name: "flow.steps.moment" })).toBeInTheDocument();
      const freeSlot = await screen.findByRole("button", { name: "09:30" });
      expect(screen.queryByRole("button", { name: "09:00" })).not.toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent(`${message} ${SLOT_ONE_LABEL}`);

      await user.click(freeSlot);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      await user.click(nextButton());
      expect(screen.getByLabelText(/flow\.details\.name/)).toHaveValue("Jane Doe");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    }
  );

  it("drops the reason for a refused time once another day is chosen", async () => {
    installFetch({ submitStatus: 409 });
    const user = userEvent.setup();
    renderForm();
    await pickFirstSlotAndContinue(user);
    await fillDetails(user);
    await user.click(confirmButton());
    await screen.findByRole("alert");

    await user.click(screen.getByRole("button", { name: formatDayButtonName(SECOND_DAY, "en") }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("scrolls a failed booking into view and clears it after a change", async () => {
    installFetch({ submitStatus: 500 });
    const user = userEvent.setup();
    renderForm();
    await pickFirstSlotAndContinue(user);
    await fillDetails(user);
    const scrollIntoView = vi.mocked(Element.prototype.scrollIntoView);
    scrollIntoView.mockClear();

    await user.click(confirmButton());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("errors.submissionFailed");
    expect(scrollIntoView.mock.contexts).toContain(alert);

    await user.click(changeMomentButton());
    await user.click(nextButton());
    await screen.findByRole("heading", { name: "flow.steps.details" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("locks the moment and the fields while the booking is being sent", async () => {
    const fetchMock = installFetch();
    const user = userEvent.setup();
    renderForm();
    await pickFirstSlotAndContinue(user);
    await fillDetails(user);
    fetchMock.mockImplementation(() => new Promise(() => {}));

    await user.click(confirmButton());

    expect(changeMomentButton()).toBeDisabled();
    for (const field of screen.getAllByRole("textbox", { name: /flow\.details/ })) {
      expect(field).toHaveAttribute("readonly");
    }
  });

  it("does not book when Next is clicked twice with saved details", async () => {
    const fetchMock = installFetch();
    const user = userEvent.setup();
    renderForm();
    await pickFirstSlotAndContinue(user);
    await fillDetails(user);
    await user.click(changeMomentButton());
    await screen.findByRole("heading", { name: "flow.steps.moment" });

    await user.dblClick(nextButton());

    expect(await screen.findByRole("heading", { name: "flow.steps.details" })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/booking")).toBe(false);
  });

  it("does not claim a booking when the answer cannot be read", async () => {
    const fetchMock = installFetch();
    const user = userEvent.setup();
    renderForm();
    await pickFirstSlotAndContinue(user);
    await fillDetails(user);
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { error: "secret internals" }));

    await user.click(confirmButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("errors.submissionFailed");
    expect(screen.queryByText(/secret internals/)).not.toBeInTheDocument();
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("secret internals");
  });

  it("lets the visitor change the moment from the details", async () => {
    installFetch();
    const user = userEvent.setup();
    renderForm();
    await pickFirstSlotAndContinue(user);
    await fillDetails(user);

    await user.click(changeMomentButton());

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "flow.steps.moment" })).toBeInTheDocument()
    );
    expect(screen.getByRole("button", { name: /09:00/, pressed: true })).toBeInTheDocument();
  });
});

describe("BookingForm: a stale draft", () => {
  it("returns a saved step 3 draft to step 1 when its time is no longer offered", async () => {
    installFetch();
    localStorage.setItem(
      "hilmar-booking-form-state",
      JSON.stringify({
        details: {
          date: FIRST_DAY,
          time: `${FIRST_DAY}T05:00:00.000Z`,
          name: "Jane Doe",
          email: "jane@example.com",
        },
        step: 3,
        timestamp: Date.now() - 60 * 60 * 1000,
      })
    );
    renderForm();
    expect(await screen.findByRole("button", { name: "09:00" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "flow.steps.details" })).toBeNull();
  });
});
