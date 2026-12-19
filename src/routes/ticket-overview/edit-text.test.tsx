import { describe, expect, test } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import "../../styles.css";
import type {
  CurrentUserResponse,
  TicketDetail,
} from "../../api/generated/model";
import {
  errorResponse,
  FICTIONAL_USER,
  fictionalCve,
  fictionalPackage,
  fictionalTicketDetail,
  jsonResponse,
  OTHER_USER,
  stubApi,
  ticketResponse,
  urlOf,
  validationError,
} from "../../test-api";
import { timesAnnounced } from "../../test-announcements";
import { nextFrames } from "../../test-frames";
import {
  ACTORS,
  animationsIn,
  announcements,
  backgroundBehind,
  boxOf,
  client,
  colorOf,
  EVENTS,
  expectAnnounced,
  expectFocusSettledOn,
  expectSuccessMessage,
  FG,
  FG_MUTED,
  later,
  leaveForTickets,
  leftInvalidated,
  mainContent,
  MAINTAINER,
  MESSAGE_CONFLICT,
  MESSAGE_GONE,
  MESSAGE_INVALID,
  MESSAGE_NOT_ACCEPTED,
  MESSAGE_TONES,
  MESSAGE_UNCONFIRMED,
  prepareEachTest,
  readsOf,
  REFERENCE,
  region,
  renderTicket,
  returnToForeground,
  type Screen,
  screenHeading,
  type Stub,
  stubTicket,
  TICKET,
  TICKETS,
  type UserBody,
  YOUR_WORK,
} from "./test-support";

// Edit title and description, the pencil at the end of the heading of the
// first part of Overview, the first tab of the Ticket screen, and its dialog
// (src/routes/ticket-overview/edit-text.tsx; docs/screens/ticket.md,
// Actions; States), at the browser's default text size, in the light theme.

prepareEachTest();

// The Ticket's own text, and that of its CVE (fictionalCve).
const OWN_TITLE = "Fictional heap overflow in fictional-lz4";
const OWN_DESCRIPTION =
  "Reported on a fictional upstream issue tracker before any CVE was requested.";
const CVE_ID = "CVE-2099-0012";
const CVE_TITLE = "Fictional flaw CVE-2099-0012";
const CVE_DESCRIPTION = "A fictional description of CVE-2099-0012.";

// What the dialog says, and the descriptions of its fields.
const INTRO_CVE =
  "A title or a description written here takes the place of that of CVE-2099-0012 for every user. CVE-2099-0012 keeps its own.";
const INTRO_NO_CVE =
  "A title or a description written here takes the place of that of a CVE associated with SNTL-12 later.";
const DESCRIPTION_HELP =
  "What the issue is, who reported it, and where it is discussed.";
const TITLE_REQUIRED = "Required without a CVE.";

// The lines below a field whose checkbox is checked: on a Ticket that opened
// with a text of its own, and on a text typed on a Ticket that opened
// without one.
const REMOVES = {
  title: "Save removes SNTL-12's own title.",
  description: "Save removes SNTL-12's own description.",
};
const NOT_KEPT = {
  title: "Save doesn't keep the typed title.",
  description: "Save doesn't keep the typed description.",
};

// The checks of the texts.
const ENTER_CVE = {
  title: "Enter a title, or use the title of CVE-2099-0012.",
  description: "Enter a description, or use the description of CVE-2099-0012.",
};
const ENTER_TITLE = "Enter a title.";
const LONGER_TITLE = "Enter at most 256 characters.";
const LONGER_DESCRIPTION = "Enter at most 4,096 characters.";

const DISCARD_CONSEQUENCE =
  "The title and the description of SNTL-12 aren't changed.";
const MESSAGE_FORBIDDEN = "You don't have permission to do this.";

// The fill of a primary button in the light theme.
const ACCENT = "rgb(9, 105, 218)";

// Alice Smith after a read of the signed-in user took her capabilities away.
const WITHOUT_CAPABILITIES: CurrentUserResponse = {
  data: { ...OTHER_USER.data, roles: [], capabilities: [] },
};

type Member = "title" | "description";

// SNTL-12 with the fields, in a status that can be one that the pinned
// contract does not list.
function ticketIn(status: string, fields: Partial<TicketDetail>): Response {
  return jsonResponse(200, {
    data: { ...fictionalTicketDetail(fields), status },
  });
}

// The members of the Ticket that a body of Update Ticket sends.
function sentMembers(body: unknown): Partial<TicketDetail> {
  if (typeof body !== "object" || body === null) {
    return {};
  }
  const title = "title" in body ? body.title : undefined;
  const description = "description" in body ? body.description : undefined;
  return {
    ...(typeof title === "string" || title === null ? { title } : {}),
    ...(typeof description === "string" || description === null
      ? { description }
      : {}),
  };
}

// Answers for Alice Smith, an analyst who holds triage_ticket, unless the
// test says otherwise, with SNTL-12, with a CVE and without a text of its own
// unless the fields say otherwise, in Analyzed or the status; and Update
// Ticket with SNTL-12 with the members that it sends, which the Ticket then
// has.
function showingText(
  fields: Partial<TicketDetail> = {},
  stub: Partial<Stub> = {},
  status = "analyzed",
) {
  let current: Partial<TicketDetail> = { ...fields };
  return stubTicket({
    ticket: () => ticketIn(status, current),
    update: (body) => {
      current = { ...current, ...sentMembers(body) };
      return ticketIn(status, current);
    },
    ...stub,
  });
}

// The bodies of the requests of Update Ticket.
function updates(spy: ReturnType<typeof stubApi>): unknown[] {
  return spy.mock.calls
    .filter(
      ([input, init]) =>
        init?.method === "PATCH" && urlOf(input).pathname === TICKET,
    )
    .map(([, init]) =>
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    );
}

function pencilOf(screen: Screen) {
  return screen.getByRole("button", {
    name: "Edit title and description",
    exact: true,
  });
}

// The pencil, also while a dialog keeps it from assistive technologies.
function anyPencil(screen: Screen) {
  return screen.getByRole("button", {
    name: "Edit title and description",
    exact: true,
    includeHidden: true,
  });
}

function textDialog(screen: Screen) {
  return screen.getByRole("dialog", {
    name: "Edit the title and the description of SNTL-12",
    exact: true,
  });
}

function discardDialog(screen: Screen) {
  return screen.getByRole("dialog", { name: "Discard changes?" });
}

function titleField(dialog: Locator) {
  return dialog.getByRole("textbox", { name: "Title", exact: true });
}

// Description, which a Ticket without a CVE shows as optional.
function descriptionField(dialog: Locator) {
  return dialog.getByRole("textbox", { name: /^Description( \(optional\))?$/ });
}

function fieldOf(dialog: Locator, member: Member) {
  return member === "title" ? titleField(dialog) : descriptionField(dialog);
}

function choiceOf(dialog: Locator, member: Member) {
  return dialog.getByRole("checkbox", {
    name: `Use the ${member} of ${CVE_ID}`,
    exact: true,
  });
}

function buttonOf(dialog: Locator, name: string) {
  return dialog.getByRole("button", { name, exact: true });
}

// What the status regions of the form say, such as the line that a checkbox
// shows as the user checks it.
function formStatus(dialog: Locator): string {
  return dialog
    .getByRole("status")
    .elements()
    .map((status) => status.textContent)
    .join("");
}

// The line below a field that says what Save does with its text, which the
// status region of the form also holds while it announces it.
function lineOf(dialog: Locator, text: string) {
  return dialog
    .getByRole("paragraph")
    .and(dialog.getByText(text, { exact: true }));
}

// Opens the dialog from the pencil and waits until a control of its form
// has the focus.
async function openText(screen: Screen) {
  await pencilOf(screen).click();
  const dialog = textDialog(screen);
  await expect
    .poll(() => {
      const active = document.activeElement;
      return (
        active instanceof HTMLInputElement && dialog.element().contains(active)
      );
    })
    .toBe(true);
  return dialog;
}

// Checks or unchecks the checkbox of the member from the keyboard, which
// keeps the focus on it.
async function toggle(dialog: Locator, member: Member) {
  const choice = choiceOf(dialog, member).element();
  if (choice instanceof HTMLElement) {
    choice.focus();
  }
  await userEvent.keyboard(" ");
}

// Opens the dialog, types the title, and saves it.
async function saveTitle(screen: Screen, title: string) {
  const dialog = await openText(screen);
  await titleField(dialog).fill(title);
  await buttonOf(dialog, "Save").click();
  return dialog;
}

describe("the pencil of the title", () => {
  test("shows to a user who holds triage_ticket at the end of the line of the heading of the first part, an icon button 24 px square named Edit title and description, which its tooltip shows", async () => {
    showingText({ title: OWN_TITLE });
    const { screen } = await renderTicket();

    const pencil = pencilOf(screen);
    await expect.element(pencil).toBeVisible();
    const part = region(screen, OWN_TITLE);
    expect(part.element().contains(pencil.element())).toBe(true);
    // Not part of the name of the heading.
    await expect
      .element(part.getByRole("heading", { level: 2 }))
      .toHaveAccessibleName(OWN_TITLE);
    expect([boxOf(pencil).width, boxOf(pencil).height]).toEqual([24, 24]);
    expect(boxOf(pencil).right).toBeCloseTo(boxOf(part).right, 0);
    // On the line of the heading, 24 px high.
    const heading = boxOf(part.getByRole("heading", { level: 2 }));
    expect(
      Math.abs(boxOf(pencil).top + 12 - (heading.top + 12)),
    ).toBeLessThanOrEqual(2);
    expect(
      pencil.element().querySelector("svg")?.getAttribute("class"),
    ).toMatch(/lucide-pencil/);

    // Keyboard focus shows the tooltip at once.
    pencil.element().focus();
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}{Tab}");

    await expect.element(pencil).toHaveFocus();
    await expect
      .element(
        page.getByRole("tooltip", { name: "Edit title and description" }),
      )
      .toBeVisible();
  });

  test("stays at the end of the first line of a title that takes several lines", async () => {
    const title = Array.from(
      { length: 12 },
      (_, index) => `Fictional word ${index + 1}`,
    ).join(" ");
    showingText({ title });
    const { screen } = await renderTicket();

    const pencil = pencilOf(screen);
    await expect.element(pencil).toBeVisible();
    const part = region(screen, title);
    const heading = boxOf(part.getByRole("heading", { level: 2 }));
    expect(heading.height).toBeGreaterThan(2 * 24);
    expect(boxOf(pencil).top).toBeLessThan(heading.top + 24);
    expect(boxOf(pencil).left).toBeGreaterThan(heading.right);
    expect(boxOf(pencil).right).toBeCloseTo(boxOf(part).right, 0);
  });

  test("shows beside No title, for a Ticket without a title", async () => {
    showingText({ cve: fictionalCve({ title: null }) });
    const { screen } = await renderTicket();

    await expect
      .element(region(screen, "No title").getByRole("button"))
      .toHaveAccessibleName("Edit title and description");
  });

  test.each([
    "new",
    "analysis",
    "analyzed",
    "resolved",
    "ignored",
    "duplicated",
    "fictional_status",
  ])("shows on a Ticket in %s", async (status) => {
    showingText(
      {
        ignore_reason: status === "ignored" ? "other" : null,
        duplicate_of_ticket_id: status === "duplicated" ? "SNTL-21" : null,
      },
      {},
      status,
    );
    const { screen } = await renderTicket();

    await expect.element(pencilOf(screen)).toBeVisible();
  });

  test.each<[string, UserBody]>([
    [
      "a user who holds manage_confidentiality alone",
      {
        data: {
          ...FICTIONAL_USER.data,
          capabilities: ["manage_confidentiality"],
        },
      },
    ],
    ["a user who holds no capability", FICTIONAL_USER],
  ])("does not show to %s", async (_, user) => {
    showingText({ title: OWN_TITLE }, { user });
    const { screen } = await renderTicket();

    await expect
      .element(
        region(screen, OWN_TITLE).getByRole("heading", { name: OWN_TITLE }),
      )
      .toBeVisible();
    await expect
      .element(region(screen, "Details").getByText("Last modified"))
      .toBeVisible();
    expect(anyPencil(screen).query()).toBeNull();
  });

  test("goes when a read of the signed-in user takes triage_ticket away while it holds the focus, and the focus moves to the screen's heading", async () => {
    let user: UserBody = OTHER_USER;
    showingText({ title: OWN_TITLE }, { user: () => user });
    const { screen } = await renderTicket();
    const pencil = pencilOf(screen);
    await expect.element(pencil).toBeVisible();
    pencil.element().focus();
    await expect.element(pencil).toHaveFocus();
    user = WITHOUT_CAPABILITIES;

    await returnToForeground();

    await expect.element(anyPencil(screen)).not.toBeInTheDocument();
    await expectFocusSettledOn(screenHeading(screen));
  });

  test("stays while its dialog is open after a read of the signed-in user takes triage_ticket away, then goes as the dialog closes, and the focus moves to the screen's heading", async () => {
    let user: UserBody = OTHER_USER;
    showingText({}, { user: () => user });
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    user = WITHOUT_CAPABILITIES;

    await returnToForeground();

    // The pencil of the assignee, behind the dialog, goes with
    // triage_ticket.
    await expect
      .element(
        screen.getByRole("button", {
          name: "Edit assignee",
          exact: true,
          includeHidden: true,
        }),
      )
      .not.toBeInTheDocument();
    await expect.element(dialog).toBeVisible();
    expect(anyPencil(screen).query()).not.toBeNull();

    await buttonOf(dialog, "Cancel").click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(anyPencil(screen)).not.toBeInTheDocument();
    await expectFocusSettledOn(screenHeading(screen));
  });
});

describe("the dialog of the title and the description", () => {
  test("is at most 560 px wide, says in fg-muted that a text written here takes the place of that of the CVE, then shows Title with the Ticket's own title, which takes the focus, and its checkbox, Description with its own description and its checkbox, and Cancel and Save, a primary button", async () => {
    showingText({ title: OWN_TITLE, description: OWN_DESCRIPTION });
    const { screen } = await renderTicket();

    const dialog = await openText(screen);

    expect(boxOf(dialog).width).toBe(560);
    const intro = dialog.getByText(INTRO_CVE, { exact: true });
    await expect.element(intro).toBeVisible();
    expect(colorOf(intro.element())).toBe(FG_MUTED);
    expect(boxOf(intro).bottom).toBeLessThan(boxOf(titleField(dialog)).top);
    const title = titleField(dialog);
    await expect.element(title).toHaveFocus();
    expect(title.element().tagName).toBe("INPUT");
    await expect.element(title).toHaveValue(OWN_TITLE);
    await expect.element(title).toBeEnabled();
    await expect.element(title).not.toHaveAccessibleDescription();
    const description = descriptionField(dialog);
    await expect.element(description).toHaveAccessibleName("Description");
    expect(description.element().tagName).toBe("TEXTAREA");
    await expect.element(description).toHaveValue(OWN_DESCRIPTION);
    await expect.element(description).toBeEnabled();
    await expect
      .element(description)
      .toHaveAccessibleDescription(DESCRIPTION_HELP);
    for (const [member, text] of [
      ["title", CVE_TITLE],
      ["description", CVE_DESCRIPTION],
    ] as const) {
      const choice = choiceOf(dialog, member);
      await expect.element(choice).not.toBeChecked();
      await expect.element(choice).toHaveAccessibleDescription(text);
      // The text of the CVE, read-only, as a value.
      const value = dialog.getByText(text, { exact: true }).element();
      expect([
        getComputedStyle(value).fontSize,
        getComputedStyle(value).color,
      ]).toEqual(["15px", FG]);
    }
    // In the order of the page: each field, then its checkbox, 4 px below
    // the description of the field, or below the field without one.
    const titleLabel = dialog.getByText(`Use the title of ${CVE_ID}`, {
      exact: true,
    });
    const descriptionLabel = dialog.getByText(
      `Use the description of ${CVE_ID}`,
      { exact: true },
    );
    expect(boxOf(titleLabel).top - boxOf(title).bottom).toBeCloseTo(4, 0);
    expect(
      boxOf(descriptionLabel).top -
        boxOf(dialog.getByText(DESCRIPTION_HELP, { exact: true })).bottom,
    ).toBeCloseTo(4, 0);
    expect(boxOf(description).top).toBeGreaterThan(
      boxOf(dialog.getByText(CVE_TITLE, { exact: true })).bottom,
    );
    expect(
      dialog
        .getByRole("button")
        .elements()
        .map((button) => button.textContent),
    ).toEqual(["Cancel", "Save"]);
    expect(
      getComputedStyle(buttonOf(dialog, "Save").element()).backgroundColor,
    ).toBe(ACCENT);
    expect(boxOf(buttonOf(dialog, "Save")).left).toBeGreaterThan(
      boxOf(buttonOf(dialog, "Cancel")).right,
    );
  });

  test("opens empty on a Ticket without a text of its own, never with the text of its CVE, each field disabled at 60 % opacity by its checkbox, checked, of which that of Title takes the focus", async () => {
    showingText();
    const { screen } = await renderTicket();

    const dialog = await openText(screen);

    await expect.element(choiceOf(dialog, "title")).toHaveFocus();
    for (const member of ["title", "description"] as const) {
      const field = fieldOf(dialog, member);
      await expect.element(field).toHaveValue("");
      await expect.element(field).toBeDisabled();
      expect(getComputedStyle(field.element()).opacity).toBe("0.6");
      await expect.element(choiceOf(dialog, member)).toBeChecked();
    }
    // The texts of the CVE show only as the meanings of the checkboxes.
    expect(dialog.getByText(CVE_TITLE).elements()).toHaveLength(1);
    expect(dialog.getByText(CVE_DESCRIPTION).elements()).toHaveLength(1);
    expect(dialog.getByText(/^Save /).query()).toBeNull();
    // The checkbox of Title is the first control in the order of the focus.
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    await expect.element(buttonOf(dialog, "Save")).toHaveFocus();
    await userEvent.keyboard("{Tab}");
    await expect.element(choiceOf(dialog, "title")).toHaveFocus();
  });

  test("checks the checkbox of the member without a text of its own alone", async () => {
    showingText({ title: OWN_TITLE });
    const { screen } = await renderTicket();

    const dialog = await openText(screen);

    await expect.element(titleField(dialog)).toHaveFocus();
    await expect.element(choiceOf(dialog, "title")).not.toBeChecked();
    await expect.element(choiceOf(dialog, "description")).toBeChecked();
    await expect.element(descriptionField(dialog)).toBeDisabled();
    await expect.element(descriptionField(dialog)).toHaveValue("");
  });

  test("describes each checkbox of a CVE without its text by No title or No description., in fg-muted", async () => {
    showingText({
      title: OWN_TITLE,
      cve: fictionalCve({ title: null, description: null }),
    });
    const { screen } = await renderTicket();

    const dialog = await openText(screen);

    for (const [member, absent] of [
      ["title", "No title"],
      ["description", "No description."],
    ] as const) {
      await expect
        .element(choiceOf(dialog, member))
        .toHaveAccessibleDescription(absent);
      expect(colorOf(dialog.getByText(absent, { exact: true }).element())).toBe(
        FG_MUTED,
      );
    }
  });

  test("cuts a long description of the CVE to its first four lines with Show more, which does not describe its checkbox", async () => {
    const long = Array.from(
      { length: 40 },
      (_, index) => `Fictional sentence ${index + 1} of the CVE.`,
    ).join(" ");
    showingText({ cve: fictionalCve({ description: long }) });
    const { screen } = await renderTicket();

    const dialog = await openText(screen);

    const more = dialog.getByRole("button", { name: "Show more" });
    await expect.element(more).toHaveAttribute("aria-expanded", "false");
    expect(boxOf(dialog.getByText(long)).height).toBe(4 * 24);
    await expect
      .element(choiceOf(dialog, "description"))
      .toHaveAccessibleDescription(long);

    await more.click();

    await expect
      .element(dialog.getByRole("button", { name: "Show less" }))
      .toHaveAttribute("aria-expanded", "true");
    expect(boxOf(dialog.getByText(long)).height).toBeGreaterThan(4 * 24);
  });

  test("breaks a word of the title of the CVE longer than its line anywhere", async () => {
    await page.viewport(320, 640);
    const title = `Fictional ${"overflow".repeat(10)}`;
    showingText({ cve: fictionalCve({ title }) });
    const { screen } = await renderTicket();

    const dialog = await openText(screen);

    const value = boxOf(dialog.getByText(title, { exact: true }));
    expect(value.right).toBeLessThanOrEqual(boxOf(dialog).right);
    expect(value.height).toBeGreaterThan(24);
  });

  test("keeps each CVE ID of its text and of its checkboxes from breaking at its hyphen", async () => {
    await page.viewport(320, 640);
    showingText();
    const { screen } = await renderTicket();

    const dialog = await openText(screen);

    const ids = dialog.getByText(CVE_ID, { exact: true }).elements();
    // Twice in the text, and once in the name of each checkbox.
    expect(ids).toHaveLength(4);
    for (const id of ids) {
      expect(getComputedStyle(id).whiteSpace).toBe("nowrap");
      expect(id.getClientRects()).toHaveLength(1);
    }
  });

  test("says for a Ticket without a CVE that a text written here takes the place of that of a CVE associated later, and shows Title, required without a CVE, and Description, optional, without checkboxes", async () => {
    showingText({ title: OWN_TITLE, cve: null });
    const { screen } = await renderTicket();

    const dialog = await openText(screen);

    await expect
      .element(dialog.getByText(INTRO_NO_CVE, { exact: true }))
      .toBeVisible();
    await expect.element(titleField(dialog)).toHaveFocus();
    await expect.element(titleField(dialog)).toHaveValue(OWN_TITLE);
    await expect
      .element(titleField(dialog))
      .toHaveAccessibleDescription(TITLE_REQUIRED);
    const description = descriptionField(dialog);
    await expect
      .element(description)
      .toHaveAccessibleName("Description (optional)");
    await expect.element(description).toHaveValue("");
    await expect.element(description).toBeEnabled();
    await expect
      .element(description)
      .toHaveAccessibleDescription(DESCRIPTION_HELP);
    expect(dialog.getByRole("checkbox").elements()).toHaveLength(0);
  });

  test("shows the Ticket as it opened until it closes, also once a read shows other texts", async () => {
    let current: Partial<TicketDetail> = { title: OWN_TITLE };
    showingText({}, { ticket: () => ticketIn("analyzed", current) });
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    // Meanwhile another user changed the title, and the CVE got a new one.
    const other = "Fictional title of another user";
    current = {
      title: other,
      description: OWN_DESCRIPTION,
      cve: fictionalCve({ title: "Fictional new title of the CVE" }),
    };

    await returnToForeground();

    await expect
      .element(
        screen.getByRole("heading", {
          level: 2,
          name: other,
          includeHidden: true,
        }),
      )
      .toBeInTheDocument();
    await expect.element(titleField(dialog)).toHaveValue(OWN_TITLE);
    await expect.element(descriptionField(dialog)).toHaveValue("");
    await expect.element(descriptionField(dialog)).toBeDisabled();
    await expect
      .element(choiceOf(dialog, "title"))
      .toHaveAccessibleDescription(CVE_TITLE);
  });
});

describe("the checkboxes of the CVE", () => {
  test("disable their field, which keeps its text and leaves the order of the keyboard focus, and enable it with its text once unchecked", async () => {
    showingText({ title: OWN_TITLE, description: OWN_DESCRIPTION });
    const { screen } = await renderTicket();
    const dialog = await openText(screen);

    await toggle(dialog, "title");

    await expect.element(choiceOf(dialog, "title")).toBeChecked();
    await expect.element(titleField(dialog)).toBeDisabled();
    await expect.element(titleField(dialog)).toHaveValue(OWN_TITLE);
    expect(getComputedStyle(titleField(dialog).element()).opacity).toBe("0.6");
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    await expect.element(buttonOf(dialog, "Save")).toHaveFocus();

    await toggle(dialog, "title");

    await expect.element(choiceOf(dialog, "title")).not.toBeChecked();
    await expect.element(titleField(dialog)).toBeEnabled();
    await expect.element(titleField(dialog)).toHaveValue(OWN_TITLE);
    expect(getComputedStyle(titleField(dialog).element()).opacity).toBe("1");
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    await expect.element(titleField(dialog)).toHaveFocus();
  });

  test.each<[Member, string]>([
    ["title", CVE_TITLE],
    ["description", CVE_DESCRIPTION],
  ])(
    "say below the %s field, in text-13 and fg-muted, once checked on the Ticket's own text, that Save removes the Ticket's own text, naming the Ticket, which the checkbox is read with after the text of the CVE and the form announces",
    async (member, cveText) => {
      showingText({ title: OWN_TITLE, description: OWN_DESCRIPTION });
      const { screen } = await renderTicket();
      const dialog = await openText(screen);

      await toggle(dialog, member);

      const line = lineOf(dialog, REMOVES[member]);
      await expect.element(line).toBeVisible();
      expect(boxOf(line).top).toBeGreaterThan(
        boxOf(fieldOf(dialog, member)).bottom,
      );
      expect(boxOf(line).bottom).toBeLessThan(
        boxOf(choiceOf(dialog, member)).top + 24,
      );
      expect([
        getComputedStyle(line.element()).fontSize,
        colorOf(line.element()),
      ]).toEqual(["13px", FG_MUTED]);
      await expect
        .element(choiceOf(dialog, member))
        .toHaveAccessibleDescription(`${cveText} ${REMOVES[member]}`);
      await expect.poll(() => formStatus(dialog)).toBe(REMOVES[member]);
      await expect.element(choiceOf(dialog, member)).toHaveFocus();

      await toggle(dialog, member);

      await expect.element(line).not.toBeInTheDocument();
      await expect
        .element(choiceOf(dialog, member))
        .toHaveAccessibleDescription(cveText);
      expect(formStatus(dialog)).toBe("");

      // Each time it shows again, it is announced again.
      await toggle(dialog, member);
      await expect.poll(() => formStatus(dialog)).toBe(REMOVES[member]);
      await expect.element(line).toBeVisible();
    },
  );

  test.each<[string, string]>([
    ["emptied", ""],
    ["left with whitespace alone", "  \t "],
    ["edited", "Fictional other title"],
  ])(
    "say, once checked on the Ticket's own title %s, that Save removes the Ticket's own title, whatever the field holds",
    async (_, text) => {
      showingText({ title: OWN_TITLE });
      const { screen } = await renderTicket();
      const dialog = await openText(screen);
      await titleField(dialog).fill(text);

      await toggle(dialog, "title");

      await expect.element(lineOf(dialog, REMOVES.title)).toBeVisible();
      await expect
        .element(choiceOf(dialog, "title"))
        .toHaveAccessibleDescription(`${CVE_TITLE} ${REMOVES.title}`);
      await expect.poll(() => formStatus(dialog)).toBe(REMOVES.title);
      await expect.element(titleField(dialog)).toHaveValue(text);
    },
  );

  test.each<[Member, string]>([
    ["title", CVE_TITLE],
    ["description", CVE_DESCRIPTION],
  ])(
    "say, once checked on a %s typed on a Ticket that opened without one, that Save doesn't keep the typed text",
    async (member, cveText) => {
      showingText();
      const { screen } = await renderTicket();
      const dialog = await openText(screen);
      await toggle(dialog, member);
      await fieldOf(dialog, member).fill("Fictional text of the user");

      await toggle(dialog, member);

      await expect.element(lineOf(dialog, NOT_KEPT[member])).toBeVisible();
      await expect
        .element(choiceOf(dialog, member))
        .toHaveAccessibleDescription(`${cveText} ${NOT_KEPT[member]}`);
      await expect.poll(() => formStatus(dialog)).toBe(NOT_KEPT[member]);
      await expect
        .element(fieldOf(dialog, member))
        .toHaveValue("Fictional text of the user");
    },
  );

  test.each([
    ["empty", ""],
    ["of whitespace alone", "  \t "],
  ])(
    "say nothing below a field %s once checked on a Ticket that opened without a text of its own",
    async (_, text) => {
      showingText();
      const { screen } = await renderTicket();
      const dialog = await openText(screen);
      await toggle(dialog, "title");
      await titleField(dialog).fill(text);

      await toggle(dialog, "title");

      await expect.element(choiceOf(dialog, "title")).toBeChecked();
      await expect
        .element(choiceOf(dialog, "title"))
        .toHaveAccessibleDescription(CVE_TITLE);
      await nextFrames();
      expect(dialog.getByText(/^Save /).query()).toBeNull();
      expect(formStatus(dialog)).toBe("");
    },
  );
});

describe("Save", () => {
  test.each<
    [string, Partial<TicketDetail>, (dialog: Locator) => Promise<void>]
  >([
    [
      "with the texts and the checkboxes with which it opened",
      { title: OWN_TITLE, description: OWN_DESCRIPTION },
      async () => undefined,
    ],
    [
      "on a Ticket without a text of its own as it opened",
      {},
      async () => undefined,
    ],
    [
      "on a Ticket without a CVE as it opened",
      { title: OWN_TITLE, cve: null },
      async () => undefined,
    ],
    [
      "on a Ticket without a CVE and without a title as it opened, without the check of Title",
      { cve: null },
      async () => undefined,
    ],
    [
      "after a text changed and typed again",
      { title: OWN_TITLE },
      async (dialog) => {
        await titleField(dialog).fill("Fictional other title");
        await titleField(dialog).fill(OWN_TITLE);
      },
    ],
    [
      "after a checkbox checked and unchecked again",
      { title: OWN_TITLE },
      async (dialog) => {
        await toggle(dialog, "title");
        await toggle(dialog, "title");
      },
    ],
  ])(
    "closes the dialog without a request %s, and returns the focus to the pencil",
    async (_, fields, edit) => {
      const spy = showingText(fields);
      const { screen } = await renderTicket();
      const dialog = await openText(screen);
      await edit(dialog);

      await buttonOf(dialog, "Save").click();

      await expect.element(dialog).not.toBeInTheDocument();
      expect(discardDialog(screen).query()).toBeNull();
      await expectFocusSettledOn(pencilOf(screen));
      expect(updates(spy)).toEqual([]);
    },
  );

  test("closes the dialog without a request after a text typed on a Ticket without one, which its checkbox then disabled, since Save changes nothing", async () => {
    const spy = showingText();
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    await toggle(dialog, "title");
    await titleField(dialog).fill("Fictional text of the user");
    await toggle(dialog, "title");

    await buttonOf(dialog, "Save").click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(updates(spy)).toEqual([]);
  });

  test("sends the title as typed, alone, busy with the fields and the checkboxes read-only until Sentinel confirms it; then closes, returns the focus to the pencil, and announces it once the read of the Ticket after it arrives", async () => {
    const response = later();
    const reread = later();
    let changed = false;
    const title = " Fictional new title ";
    const spy = showingText(
      {},
      {
        ticket: () =>
          changed
            ? reread.promise
            : ticketResponse(
                fictionalTicketDetail({
                  title: OWN_TITLE,
                  description: OWN_DESCRIPTION,
                }),
              ),
        update: () => {
          changed = true;
          return response.promise;
        },
      },
    );
    const { screen } = await renderTicket();
    const reads = readsOf(spy, TICKET);

    const dialog = await saveTitle(screen, title);

    const save = buttonOf(dialog, "Save");
    await expect.element(save).toHaveAttribute("aria-disabled", "true");
    expect(animationsIn(save.element())).toEqual(["spin"]);
    expect(updates(spy)).toEqual([{ title }]);
    await expect.element(buttonOf(dialog, "Cancel")).toBeDisabled();
    for (const member of ["title", "description"] as const) {
      await expect.element(fieldOf(dialog, member)).toHaveAttribute("readonly");
    }
    // Typing, Enter in Title, which keeps the focus, a click on Save, the
    // checkboxes, and Escape change nothing.
    titleField(dialog).element().focus();
    await userEvent.keyboard("X{Enter}");
    await save.click({ force: true });
    await toggle(dialog, "title");
    await dialog
      .getByText(`Use the description of ${CVE_ID}`, { exact: true })
      .click();
    await userEvent.keyboard("{Escape}");
    await nextFrames();
    await expect.element(dialog).toBeVisible();
    expect(discardDialog(screen).query()).toBeNull();
    await expect.element(titleField(dialog)).toHaveValue(title);
    await expect.element(choiceOf(dialog, "title")).not.toBeChecked();
    await expect.element(choiceOf(dialog, "description")).not.toBeChecked();
    expect(updates(spy)).toHaveLength(1);

    response.resolve(
      ticketResponse(
        fictionalTicketDetail({ title, description: OWN_DESCRIPTION }),
      ),
    );

    await expect.element(dialog).not.toBeInTheDocument();
    await expectFocusSettledOn(pencilOf(screen));
    await expect.poll(() => readsOf(spy, TICKET)).toBe(reads + 1);
    await nextFrames();
    expect(announcements()).not.toContain("changed.");
    reread.resolve(
      ticketResponse(
        fictionalTicketDetail({ title, description: OWN_DESCRIPTION }),
      ),
    );

    await expect.poll(() => announcements()).toContain("Title changed.");
    await expect
      .element(screen.getByRole("heading", { level: 2, name: title.trim() }))
      .toBeVisible();
    expect(document.activeElement).toBe(pencilOf(screen).element());
  });

  test.each<
    [
      string,
      Partial<TicketDetail>,
      (dialog: Locator) => Promise<void>,
      unknown,
      string,
    ]
  >([
    [
      "the description alone",
      { title: OWN_TITLE, description: OWN_DESCRIPTION },
      async (dialog) => {
        await descriptionField(dialog).fill("Fictional\nnew description");
      },
      { description: "Fictional\nnew description" },
      "Description changed.",
    ],
    [
      "both texts",
      { title: OWN_TITLE, description: OWN_DESCRIPTION },
      async (dialog) => {
        await titleField(dialog).fill("Fictional new title");
        await descriptionField(dialog).fill("Fictional new description");
      },
      {
        title: "Fictional new title",
        description: "Fictional new description",
      },
      "Title and description changed.",
    ],
    [
      "null for the Ticket's own title whose checkbox is checked, which gives it back the title of its CVE, without the text of the CVE",
      { title: OWN_TITLE, description: OWN_DESCRIPTION },
      async (dialog) => {
        await toggle(dialog, "title");
      },
      { title: null },
      "Title changed.",
    ],
    [
      "null for both texts whose checkboxes are checked",
      { title: OWN_TITLE, description: OWN_DESCRIPTION },
      async (dialog) => {
        await toggle(dialog, "title");
        await toggle(dialog, "description");
      },
      { title: null, description: null },
      "Title and description changed.",
    ],
    [
      "the texts typed on a Ticket without its own, never the texts of its CVE",
      {},
      async (dialog) => {
        await toggle(dialog, "title");
        await toggle(dialog, "description");
        await titleField(dialog).fill("Fictional own title");
        await descriptionField(dialog).fill("Fictional own description");
      },
      {
        title: "Fictional own title",
        description: "Fictional own description",
      },
      "Title and description changed.",
    ],
    [
      "null for a Description emptied on a Ticket without a CVE, which is no description",
      { title: OWN_TITLE, description: OWN_DESCRIPTION, cve: null },
      async (dialog) => {
        await descriptionField(dialog).fill("");
      },
      { description: null },
      "Description changed.",
    ],
    [
      "null for a Description of whitespace alone on a Ticket without a CVE",
      { title: OWN_TITLE, description: OWN_DESCRIPTION, cve: null },
      async (dialog) => {
        await descriptionField(dialog).fill(" \n ");
      },
      { description: null },
      "Description changed.",
    ],
    [
      "a title on a Ticket without a CVE and without a title, without its empty Description",
      { cve: null },
      async (dialog) => {
        await titleField(dialog).fill("Fictional own title");
      },
      { title: "Fictional own title" },
      "Title changed.",
    ],
    [
      "null for a field disabled by its checkbox whose text is longer than Sentinel takes, which Save does not check",
      { title: OWN_TITLE },
      async (dialog) => {
        await titleField(dialog).fill("a".repeat(257));
        await toggle(dialog, "title");
      },
      { title: null },
      "Title changed.",
    ],
  ])("sends %s, and announces it", async (_, fields, edit, body, outcome) => {
    const spy = showingText(fields);
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    await edit(dialog);

    await buttonOf(dialog, "Save").click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(updates(spy)).toEqual([body]);
    await expect.poll(() => announcements()).toContain(outcome);
  });

  test("submits with Enter in Title", async () => {
    const spy = showingText({ title: OWN_TITLE });
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    await titleField(dialog).fill("Fictional new title");

    await userEvent.keyboard("{Enter}");

    await expect.element(dialog).not.toBeInTheDocument();
    expect(updates(spy)).toEqual([{ title: "Fictional new title" }]);
  });

  test("takes a title of 256 characters and a description of 4,096, counted by code point as Sentinel counts them", async () => {
    const spy = showingText({ title: OWN_TITLE, description: OWN_DESCRIPTION });
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    // Each emoji takes two UTF-16 code units.
    const title = "😀".repeat(256);
    const description = "😀".repeat(4096);
    await titleField(dialog).fill(title);
    await descriptionField(dialog).fill(description);

    await buttonOf(dialog, "Save").click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(updates(spy)).toEqual([{ title, description }]);
  });
});

describe("the checks of Save", () => {
  test.each<[string, Member, string, string]>([
    ["an empty Title", "title", "", ENTER_CVE.title],
    ["a Title of whitespace alone", "title", "   ", ENTER_CVE.title],
    ["an empty Description", "description", "", ENTER_CVE.description],
    [
      "a Description of whitespace alone",
      "description",
      " \n ",
      ENTER_CVE.description,
    ],
    [
      "a Title of more than 256 characters",
      "title",
      "a".repeat(257),
      LONGER_TITLE,
    ],
    [
      "a Description of more than 4,096 characters",
      "description",
      "a".repeat(4097),
      LONGER_DESCRIPTION,
    ],
  ])(
    "states the error of %s at the field alone, announced after its label, while the focus stays on Save, without a request, until the field changes",
    async (_, member, text, message) => {
      const spy = showingText({
        title: OWN_TITLE,
        description: OWN_DESCRIPTION,
      });
      const { screen } = await renderTicket();
      const dialog = await openText(screen);
      const field = fieldOf(dialog, member);
      await field.fill(text);

      await buttonOf(dialog, "Save").click();

      await expect
        .element(field)
        .toHaveAccessibleDescription(
          member === "title" ? message : `${DESCRIPTION_HELP} ${message}`,
        );
      await expect.element(field).toBeInvalid();
      await expectAnnounced(
        `${member === "title" ? "Title" : "Description"}: ${message}`,
        buttonOf(dialog, "Save"),
      );
      // The checkbox is never invalid.
      await expect.element(choiceOf(dialog, member)).not.toBeInvalid();
      expect(updates(spy)).toEqual([]);
      const error = dialog.getByText(message, { exact: true });
      expect(boxOf(error).top).toBeGreaterThan(boxOf(field).bottom);
      expect(boxOf(error).bottom).toBeLessThan(
        boxOf(choiceOf(dialog, member)).top + 24,
      );

      await field.fill(`${text.slice(0, -1)}F`);

      await expect.element(field).not.toBeInvalid();
      await expect.element(error).not.toBeInTheDocument();
    },
  );

  test("asks for a title, or the title of the CVE, after its checkbox was unchecked on a Ticket without its own, announced after its label, while the focus stays on Save", async () => {
    const spy = showingText();
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    await toggle(dialog, "title");

    await buttonOf(dialog, "Save").click();

    await expect
      .element(titleField(dialog))
      .toHaveAccessibleDescription(ENTER_CVE.title);
    await expectAnnounced(
      `Title: ${ENTER_CVE.title}`,
      buttonOf(dialog, "Save"),
    );
    expect(updates(spy)).toEqual([]);
  });

  test("removes the error of a field once its checkbox is checked, and Save then sends null", async () => {
    const spy = showingText({ title: OWN_TITLE });
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    await titleField(dialog).fill("");
    await buttonOf(dialog, "Save").click();
    await expect.element(titleField(dialog)).toBeInvalid();

    await toggle(dialog, "title");

    await expect.element(titleField(dialog)).not.toBeInvalid();
    await expect
      .element(dialog.getByText(ENTER_CVE.title))
      .not.toBeInTheDocument();
    await buttonOf(dialog, "Save").click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(updates(spy)).toEqual([{ title: null }]);
  });

  test("asks for a title on a Ticket without a CVE, as Create Ticket does, announced after its label, while the focus stays on Save, and takes an empty Description", async () => {
    const spy = showingText({ title: OWN_TITLE, cve: null });
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    await titleField(dialog).fill(" ");

    await buttonOf(dialog, "Save").click();

    await expect
      .element(titleField(dialog))
      .toHaveAccessibleDescription(`${TITLE_REQUIRED} ${ENTER_TITLE}`);
    await expectAnnounced(`Title: ${ENTER_TITLE}`, buttonOf(dialog, "Save"));
    await expect.element(descriptionField(dialog)).not.toBeInvalid();
    expect(updates(spy)).toEqual([]);
  });

  test("asks for a title on a Ticket without a CVE and without a title once a description is typed, announced after its label, while the focus stays on Save, without a request", async () => {
    const spy = showingText({ cve: null });
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    await descriptionField(dialog).fill("Fictional own description");

    await buttonOf(dialog, "Save").click();

    await expect
      .element(titleField(dialog))
      .toHaveAccessibleDescription(`${TITLE_REQUIRED} ${ENTER_TITLE}`);
    await expect.element(titleField(dialog)).toBeInvalid();
    await expectAnnounced(`Title: ${ENTER_TITLE}`, buttonOf(dialog, "Save"));
    await expect.element(descriptionField(dialog)).not.toBeInvalid();
    await expect.element(dialog).toBeVisible();
    expect(updates(spy)).toEqual([]);
  });

  test("shows each error at its field, announced each after its label, in the order of the form, while the focus stays on Save, and announces the errors of each submission that fails", async () => {
    const spy = showingText({ title: OWN_TITLE, description: OWN_DESCRIPTION });
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    await titleField(dialog).fill("");
    await descriptionField(dialog).fill("a".repeat(4097));

    await buttonOf(dialog, "Save").click();

    await expect
      .element(titleField(dialog))
      .toHaveAccessibleDescription(ENTER_CVE.title);
    await expect
      .element(descriptionField(dialog))
      .toHaveAccessibleDescription(`${DESCRIPTION_HELP} ${LONGER_DESCRIPTION}`);
    await expectAnnounced(
      `Title: ${ENTER_CVE.title} Description: ${LONGER_DESCRIPTION}`,
      buttonOf(dialog, "Save"),
    );
    expect(updates(spy)).toEqual([]);

    // The error of Title goes as it changes, and the next submission that
    // fails announces the error of Description alone.
    await titleField(dialog).fill("F");
    await expect.element(titleField(dialog)).not.toBeInvalid();
    await buttonOf(dialog, "Save").click();
    await expectAnnounced(
      `Description: ${LONGER_DESCRIPTION}`,
      buttonOf(dialog, "Save"),
    );
    expect(updates(spy)).toEqual([]);
  });

  test("announces the error of Title after Enter in it, after its label, while Title keeps the focus", async () => {
    showingText({ title: OWN_TITLE });
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    await titleField(dialog).fill("a".repeat(257));

    await userEvent.keyboard("{Enter}");

    await expect.element(titleField(dialog)).toBeInvalid();
    await expectAnnounced(`Title: ${LONGER_TITLE}`, titleField(dialog));
  });
});

// A response of Update Ticket that the code that reads it cannot read, a
// fault of the UI itself rather than a failure of the request, while the
// reads keep their answers.
function faulty(): Response {
  const response = ticketResponse(
    fictionalTicketDetail({ title: "Fictional new title" }),
  );
  Object.defineProperty(response, "headers", {
    get: () => {
      throw new TypeError("Cannot read properties of undefined");
    },
  });
  return response;
}

describe("a failure of Save", () => {
  test.each<[string, () => Response, Member[]]>([
    [
      "a field error of a VALIDATION_ERROR for title",
      () => validationError([["body", "title"]]),
      ["title"],
    ],
    [
      "a field error of a VALIDATION_ERROR for description",
      () => validationError([["body", "description"]]),
      ["description"],
    ],
    [
      "field errors of a VALIDATION_ERROR for both",
      () =>
        validationError([
          ["body", "description"],
          ["body", "title"],
        ]),
      ["title", "description"],
    ],
  ])(
    "shows %s at its field, announced each after its label, in the order of the form, while the focus stays on Save, keeping the input, until the input changes",
    async (_, failure, members) => {
      showingText({}, { update: failure });
      const { screen } = await renderTicket();
      const dialog = await openText(screen);
      await toggle(dialog, "title");
      await toggle(dialog, "description");
      await titleField(dialog).fill("Fictional own title");
      await descriptionField(dialog).fill("Fictional own description");

      await buttonOf(dialog, "Save").click();

      for (const member of members) {
        await expect.element(fieldOf(dialog, member)).toBeInvalid();
        await expect
          .element(fieldOf(dialog, member))
          .toHaveAccessibleDescription(new RegExp(`${MESSAGE_INVALID}$`));
      }
      await expectAnnounced(
        members
          .map(
            (member) =>
              `${member === "title" ? "Title" : "Description"}: ${MESSAGE_INVALID}`,
          )
          .join(" "),
        buttonOf(dialog, "Save"),
      );
      expect(dialog.getByText(MESSAGE_NOT_ACCEPTED).query()).toBeNull();
      await expect
        .element(titleField(dialog))
        .toHaveValue("Fictional own title");

      await fieldOf(dialog, members[0]!).fill(
        members[0] === "title"
          ? "Fictional own titleF"
          : "Fictional own descriptionF",
      );

      await expect.element(fieldOf(dialog, members[0]!)).not.toBeInvalid();
    },
  );

  test.each<
    [
      string,
      () => Response | Promise<Response>,
      string,
      keyof typeof MESSAGE_TONES,
      boolean,
    ]
  >([
    [
      "a 404 of a Ticket that the user no longer sees",
      () => errorResponse(404, "TICKET_NOT_FOUND"),
      MESSAGE_GONE,
      "danger",
      false,
    ],
    [
      "a 409 with a code that the pinned contract does not list",
      () => errorResponse(409, "FICTIONAL_CONFLICT"),
      MESSAGE_CONFLICT,
      "danger",
      false,
    ],
    [
      "a 403",
      () => errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION"),
      MESSAGE_FORBIDDEN,
      "danger",
      false,
    ],
    [
      "a 422 with a code that the pinned contract does not list",
      () => errorResponse(422, "FICTIONAL_INVALID"),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "a VALIDATION_ERROR of no field of the form",
      () => validationError([["body"]]),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "a status and a code that the pinned contract does not list",
      () => errorResponse(418, "FICTIONAL_CODE"),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "a 503, as a warning with its reference",
      () => errorResponse(503, "FICTIONAL_UNAVAILABLE"),
      MESSAGE_UNCONFIRMED,
      "warning",
      true,
    ],
    [
      "a network failure, as a warning",
      () => Promise.reject(new TypeError("Failed to fetch")),
      MESSAGE_UNCONFIRMED,
      "warning",
      false,
    ],
  ])(
    "shows %s at the top of the form, announced with its reference, while the focus stays on Save, and keeps the input",
    async (_, failure, message, tone, referenced) => {
      const spy = showingText({ title: OWN_TITLE }, { update: failure });
      const { screen } = await renderTicket();
      const reads = readsOf(spy, TICKET);

      const dialog = await saveTitle(screen, "Fictional new title");

      const error = dialog.getByText(message, { exact: true });
      await expect.element(error).toBeVisible();
      expect(backgroundBehind(error.element())).toBe(MESSAGE_TONES[tone]);
      await expectAnnounced(
        referenced ? `${message} ${REFERENCE}` : message,
        buttonOf(dialog, "Save"),
      );
      expect(boxOf(error).bottom).toBeLessThan(boxOf(titleField(dialog)).top);
      if (referenced) {
        await expect
          .element(dialog.getByText(REFERENCE, { exact: true }))
          .toBeVisible();
      } else {
        expect(dialog.getByText(/^Reference:/).query()).toBeNull();
      }
      await expect.element(titleField(dialog)).not.toBeInvalid();
      await expect
        .element(titleField(dialog))
        .toHaveValue("Fictional new title");
      await expect
        .element(buttonOf(dialog, "Save"))
        .not.toHaveAttribute("aria-disabled");
      // Whatever its outcome, the screen reads again what it affects.
      await expect.poll(() => readsOf(spy, TICKET)).toBe(reads + 1);
    },
  );

  test("removes the error at the top of the form as Save sends again", async () => {
    let fail = true;
    const response = later();
    const spy = showingText(
      { title: OWN_TITLE },
      {
        update: () =>
          fail ? errorResponse(409, "FICTIONAL_CONFLICT") : response.promise,
      },
    );
    const { screen } = await renderTicket();
    const dialog = await saveTitle(screen, "Fictional new title");
    const error = dialog.getByText(MESSAGE_CONFLICT, { exact: true });
    await expect.element(error).toBeVisible();
    fail = false;

    await buttonOf(dialog, "Save").click();

    await expect
      .element(buttonOf(dialog, "Save"))
      .toHaveAttribute("aria-disabled", "true");
    await expect.element(error).not.toBeInTheDocument();
    expect(updates(spy)).toHaveLength(2);
    response.resolve(
      ticketResponse(fictionalTicketDetail({ title: "Fictional new title" })),
    );
    await expect.element(dialog).not.toBeInTheDocument();
  });

  test("leaves a failure of the UI itself to the page of a failure of the UI", async () => {
    showingText({ title: OWN_TITLE }, { update: faulty });
    const { screen } = await renderTicket();

    await saveTitle(screen, "Fictional new title");

    await expect
      .element(
        screen.getByRole("heading", {
          level: 1,
          name: "Something went wrong",
        }),
      )
      .toBeVisible();
  });
});

describe("leaving the dialog of the title and the description", () => {
  test("asks before Cancel discards a text, saying that the title and the description aren't changed, keeps the input on Keep editing, and closes on Discard", async () => {
    const spy = showingText({ title: OWN_TITLE });
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    await titleField(dialog).fill("Fictional new title");

    await buttonOf(dialog, "Cancel").click();

    const discard = discardDialog(screen);
    await expect
      .element(discard.getByText(DISCARD_CONSEQUENCE, { exact: true }))
      .toBeVisible();
    await discard.getByRole("button", { name: "Keep editing" }).click();
    await expect.element(discard).not.toBeInTheDocument();
    await expect.element(dialog).toBeVisible();
    await expect
      .poll(() => dialog.element().contains(document.activeElement))
      .toBe(true);
    await expect.element(titleField(dialog)).toHaveValue("Fictional new title");

    await userEvent.keyboard("{Escape}");
    await expect.element(discard).toBeVisible();
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expectFocusSettledOn(pencilOf(screen));
    expect(updates(spy)).toEqual([]);
  });

  test("asks before Escape discards a checkbox checked", async () => {
    showingText({ title: OWN_TITLE });
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    await toggle(dialog, "title");

    await userEvent.keyboard("{Escape}");

    await expect
      .element(discardDialog(screen).getByText(DISCARD_CONSEQUENCE))
      .toBeVisible();
  });

  test("asks before a navigation of the UI discards a text, and keeps the dialog on Keep editing", async () => {
    showingText({ title: OWN_TITLE });
    const { router, screen } = await renderTicket();
    const dialog = await openText(screen);
    await titleField(dialog).fill("Fictional new title");

    void router.navigate({ to: "/tickets" });

    const discard = discardDialog(screen);
    await expect
      .element(discard.getByText(DISCARD_CONSEQUENCE, { exact: true }))
      .toBeVisible();
    await discard.getByRole("button", { name: "Keep editing" }).click();
    await expect.element(dialog).toBeVisible();
    expect(router.state.location.pathname).toBe("/tickets/SNTL-12");
  });

  test.each(["Cancel", "Escape"])(
    "closes at once on %s with the input with which it opened, also after a change was undone",
    async (way) => {
      showingText({ title: OWN_TITLE });
      const { screen } = await renderTicket();
      const dialog = await openText(screen);
      await titleField(dialog).fill("Fictional new title");
      await titleField(dialog).fill(OWN_TITLE);

      if (way === "Escape") {
        await userEvent.keyboard("{Escape}");
      } else {
        await buttonOf(dialog, "Cancel").click();
      }

      await expect.element(dialog).not.toBeInTheDocument();
      expect(discardDialog(screen).query()).toBeNull();
      await expectFocusSettledOn(pencilOf(screen));
    },
  );
});

// The outcomes of a change that ends after the user left the tab or the
// screen: the answer of Sentinel, the message, and its tone.
const LEFT: [string, () => Response, string, keyof typeof MESSAGE_TONES][] = [
  [
    "the outcome of a change",
    () =>
      ticketResponse(fictionalTicketDetail({ title: "Fictional new title" })),
    "Title changed.",
    "success",
  ],
  [
    "a failure with a 409 code that the pinned contract does not list, in the presentation of its status,",
    () => errorResponse(409, "FICTIONAL_CONFLICT"),
    MESSAGE_CONFLICT,
    "danger",
  ],
  [
    "a failure with a 503, as a warning,",
    () => errorResponse(503, "SERVICE_UNAVAILABLE"),
    MESSAGE_UNCONFIRMED,
    "warning",
  ],
];

// Opens the dialog, saves another title, and waits until the change is in
// progress.
async function startChange(screen: Screen) {
  const dialog = await saveTitle(screen, "Fictional new title");
  await expect
    .element(buttonOf(dialog, "Save"))
    .toHaveAttribute("aria-disabled", "true");
}

describe("the outcome of a change of the title and the description", () => {
  test("reads again the Ticket, the work of a maintainer on it, the users who acted on it, its audit log, and the reads of the Ticket list, but not its duplicates", async () => {
    const spy = showingText(
      { title: OWN_TITLE, packages: [fictionalPackage()] },
      {
        user: {
          data: { ...MAINTAINER.data, capabilities: ["triage_ticket"] },
        },
      },
    );
    const { screen } = await renderTicket();
    await expect.poll(() => readsOf(spy, YOUR_WORK)).toBe(1);
    await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
    const reads = {
      ticket: readsOf(spy, TICKET),
      actors: readsOf(spy, ACTORS),
      work: readsOf(spy, YOUR_WORK),
      duplicates: readsOf(spy, TICKETS),
    };
    // The user saw the Ticket list and Audit log before, which wait in the
    // cache.
    client.setQueryData([EVENTS], {});
    client.setQueryData([TICKETS, { page: 1 }], {});

    await saveTitle(screen, "Fictional new title");

    await expect.poll(() => readsOf(spy, TICKET)).toBe(reads.ticket + 1);
    await expect.poll(() => readsOf(spy, ACTORS)).toBe(reads.actors + 1);
    await expect.poll(() => readsOf(spy, YOUR_WORK)).toBe(reads.work + 1);
    await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
    expect(leftInvalidated(EVENTS)).toBe(true);
    expect(leftInvalidated(TICKETS)).toBe(true);
    expect(readsOf(spy, TICKETS)).toBe(reads.duplicates);
  });

  test("shows the outcome in the message area when the read of the Ticket after it fails", async () => {
    let changed = false;
    showingText(
      {},
      {
        ticket: () =>
          changed
            ? errorResponse(503, "SERVICE_UNAVAILABLE")
            : ticketResponse(fictionalTicketDetail({ title: OWN_TITLE })),
        update: () => {
          changed = true;
          return ticketResponse(
            fictionalTicketDetail({ description: "Fictional description" }),
          );
        },
      },
    );
    const { screen } = await renderTicket();
    const dialog = await openText(screen);
    await toggle(dialog, "description");
    await descriptionField(dialog).fill("Fictional description");

    await buttonOf(dialog, "Save").click();

    await expectSuccessMessage(screen, "Description changed.");
    expect(screen.getByText(/^SNTL-12:/).query()).toBeNull();
  });

  test.each(LEFT)(
    "shows %s that ends after the user left the tab in the message area of the Ticket screen, which it does not name",
    async (_, answer, text, tone) => {
      const response = later();
      showingText({ title: OWN_TITLE }, { update: () => response.promise });
      const { router, screen } = await renderTicket();
      await startChange(screen);

      await router.navigate({
        to: "/tickets/$ticketId/audit-log",
        params: { ticketId: "SNTL-12" },
      });
      await expect
        .element(screen.getByRole("tabpanel", { name: "Audit log" }))
        .toBeVisible();
      response.resolve(answer());

      const message = mainContent(screen).getByText(text, { exact: true });
      await expect.element(message).toBeVisible();
      expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES[tone]);
      expect(screen.getByText(/^SNTL-12:/).query()).toBeNull();
      // The message alone announces it, with its reference when it shows one.
      const referenced =
        mainContent(screen).getByText(REFERENCE, { exact: true }).query() !==
        null;
      expect(timesAnnounced(referenced ? `${text} ${REFERENCE}` : text)).toBe(
        1,
      );
    },
  );

  test.each(LEFT)(
    "shows %s that ends after the user left the screen in the message area, naming the Ticket with a link to it",
    async (_, answer, text, tone) => {
      const response = later();
      showingText({ title: OWN_TITLE }, { update: () => response.promise });
      const { router, screen } = await renderTicket();
      await startChange(screen);

      await leaveForTickets(router, screen);
      response.resolve(answer());

      const message = mainContent(screen).getByText(`SNTL-12: ${text}`, {
        exact: true,
      });
      await expect.element(message).toBeVisible();
      expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES[tone]);
      await expect
        .element(screen.getByRole("link", { name: "SNTL-12", exact: true }))
        .toHaveAttribute("href", "/tickets/SNTL-12");
    },
  );
});
