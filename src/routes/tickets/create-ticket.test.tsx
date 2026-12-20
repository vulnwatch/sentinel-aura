import { describe, expect, test } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import "../../styles.css";
import { getGetCveQueryKey } from "../../api/generated/cves";
import type { TicketCVEConflictErrorResponse } from "../../api/generated/model";
import {
  errorResponse,
  fictionalCve,
  fictionalTicketDetail,
  jsonResponse,
  ticketResponse,
  validationError,
} from "../../test-api";
import { announcementNode, timesAnnounced } from "../../test-announcements";
import { nextFrames } from "../../test-frames";
import {
  ALL_PAGE,
  ATTENTION,
  client,
  CONFIDENTIAL_CREATOR,
  countQuery,
  createButton,
  createDialog,
  createdTicket,
  creations,
  CREATOR,
  EMBARGO_ANALYST,
  FILTERS,
  later,
  openCreate,
  prepareEachTest,
  queriesOf,
  renderApp,
  returnToForeground,
  type Screen,
  stubTickets,
  tableOf,
  TICKETS,
  UNLISTED_ELIGIBILITY,
  withEligibility,
} from "./test-support";

// Create Ticket, the dialog that the Ticket list opens from its heading row
// (src/routes/tickets/create-ticket.tsx; docs/screens/ticket-list.md,
// Actions; States), at the browser's default text size, in the light theme.

prepareEachTest();

// What the dialog says that the creation does.
const ASSIGNED =
  "Once created, the Ticket opens, assigned to you, in Analysis.";
const IN_NEW = "Once created, the Ticket opens in New, without an assignee.";

// The descriptions of the fields.
const TITLE_DESCRIPTION =
  "Required without a CVE ID. It takes the place of the title of the CVE.";
const DESCRIPTION_DESCRIPTION =
  "What the issue is, who reported it, and where it is discussed. It takes the place of the description of the CVE.";
const CONFIDENTIAL_MEANING =
  "Only the users who see every Ticket, those you grant access to, and the maintainers of its packages see it. For a vulnerability under embargo.";

// What the question before discarding the input says, and what it says after
// a creation that Sentinel did not confirm.
const DISCARD_CONSEQUENCE = "The Ticket that you entered isn't created.";
const DISCARD_MAY_EXIST =
  "Sentinel may have created the Ticket that you entered: the All view of the Ticket list shows it if it did.";

// The messages of the checks and of the failures (docs/behaviors.md, Default
// Presentation by Status; Retries and Unconfirmed Changes).
const MESSAGE_TITLE_OR_CVE = "Enter a title or a CVE ID.";
const MESSAGE_FORMAT = "Enter a CVE ID, such as CVE-2099-1234.";
const MESSAGE_INVALID = "This value isn't valid.";
const MESSAGE_NOT_ACCEPTED = "Sentinel didn't accept this request.";
const MESSAGE_FORBIDDEN = "You don't have permission to do this.";
const MESSAGE_CONFLICT =
  "This can't be done in the current state, which may have changed. Check it and try again.";
const MESSAGE_UNCONFIRMED =
  "Sentinel didn't confirm this change. It may have taken effect: check before trying again.";

// The reference of the errors of the tests (src/test-api.ts).
const REFERENCE = "Reference: 01890a5d-ac96-774b-bcce-b302099a8057";

// The colors of docs/design-system.md (Color Tokens; Tones) in the light
// theme: fg-muted, and the backgrounds of the messages of each tone.
const FG_MUTED = "rgb(89, 99, 110)";
const MESSAGE_TONES = {
  success: "rgb(218, 251, 225)",
  warning: "rgb(255, 248, 197)",
  danger: "rgb(255, 235, 233)",
} as const;

// The mark of a High severity in the light theme (docs/design-system.md,
// Severity Marks).
const MARK_HIGH = "rgb(247, 107, 21)";

const NEW_TICKET = `${TICKETS}/SNTL-42`;

function titleField(dialog: Locator) {
  return dialog.getByRole("textbox", { name: "Title", exact: true });
}

function descriptionField(dialog: Locator) {
  return dialog.getByRole("textbox", {
    name: "Description (optional)",
    exact: true,
  });
}

function cveField(dialog: Locator) {
  return dialog.getByRole("textbox", {
    name: "CVE ID (optional)",
    exact: true,
  });
}

// The select of the severity, named by what it shows and its label.
function severitySelect(dialog: Locator, shows?: string) {
  return shows === undefined
    ? dialog.getByRole("button", { name: /Severity \(optional\)$/ })
    : dialog.getByRole("button", {
        name: `${shows} Severity (optional)`,
        exact: true,
      });
}

function confidentialBox(dialog: Locator) {
  return dialog.getByRole("checkbox", { name: "Confidential", exact: true });
}

function submitButton(dialog: Locator) {
  return dialog.getByRole("button", { name: "Create Ticket", exact: true });
}

function cancelButton(dialog: Locator) {
  return dialog.getByRole("button", { name: "Cancel", exact: true });
}

function discardDialog(screen: Screen) {
  return screen.getByRole("dialog", { name: "Discard changes?" });
}

function heading(screen: Screen, name: string) {
  return screen.getByRole("heading", { level: 1, name, exact: true });
}

// Opens the options of the severity, and returns them.
async function openSeverities(dialog: Locator) {
  await severitySelect(dialog).click();
  const options = page.getByRole("listbox", { name: "Severity (optional)" });
  await expect.element(options).toBeVisible();
  return options;
}

async function chooseSeverity(dialog: Locator, name: string) {
  const options = await openSeverities(dialog);
  await options.getByRole("option", { name, exact: true }).click();
  await expect.element(options).not.toBeInTheDocument();
}

// Checks or unchecks Confidential, with a click on its label, as its box
// covers its input.
async function toggleConfidential(dialog: Locator) {
  await dialog.getByText("Confidential", { exact: true }).click();
}

// The 409 TICKET_CVE_CONFLICT of a CVE that another Ticket holds.
function conflict(existing: unknown): Response {
  const body: Omit<TicketCVEConflictErrorResponse, "existing_ticket_id"> & {
    existing_ticket_id?: unknown;
  } = { code: "TICKET_CVE_CONFLICT", detail: "A fictional detail" };
  if (existing !== undefined) {
    body.existing_ticket_id = existing;
  }
  return jsonResponse(409, body);
}

// Answers Get Ticket of SNTL-42, the new Ticket, as its screen reads it, and
// every other read under a Ticket with a 404.
function newTicketScreen(path: string): Response {
  return path === NEW_TICKET
    ? ticketResponse(
        fictionalTicketDetail({
          ticket_id: "SNTL-42",
          status: "analysis",
          title: "Fictional embargoed flaw",
          cve: null,
        }),
      )
    : errorResponse(404, "RESOURCE_NOT_FOUND");
}

// The color behind an element: the background of the nearest element, itself
// or one that contains it, that has one.
function backgroundBehind(element: Element): string {
  for (
    let current: Element | null = element;
    current;
    current = current.parentElement
  ) {
    const background = getComputedStyle(current).backgroundColor;
    if (background !== "rgba(0, 0, 0, 0)") {
      return background;
    }
  }
  return "transparent";
}

// Waits until the announcer of the page announces the words once, such as
// the message at the top of the dialog with its reference, or the errors of
// its fields each after the label of its field, and checks that the focus
// stays where it was, on the element given, such as Create Ticket, which the
// user pressed (docs/behaviors.md, Accessibility, Announcements), also once
// the effects of the render that showed the errors have run.
async function expectAnnounced(words: string, holder: Locator) {
  await expect.poll(() => timesAnnounced(words)).toBe(1);
  await expect.element(holder).toHaveFocus();
  await nextFrames();
  expect(document.activeElement).toBe(holder.element());
}

// A message of the message area, by its words (src/components/message-area.tsx).
function areaMessage(screen: Screen, words: string): Locator {
  return screen
    .getByRole("region", { name: "Messages", exact: true })
    .getByRole("group", { name: words, exact: true });
}

// Whether the query is to be read again, as a screen that shows it does as
// it opens.
function invalidated(queryKey: readonly unknown[]): boolean {
  return client.getQueryState(queryKey)?.isInvalidated === true;
}

// Renders the Ticket list for the user and waits until it shows its rows,
// the attention summary, and the counts of the views, so that the reads that
// a test counts after it are its own.
async function renderList(path = "/tickets") {
  const rendered = await renderApp(path);
  await expect
    .element(
      tableOf(rendered.screen).getByRole("rowheader", { name: "SNTL-1" }),
    )
    .toBeVisible();
  await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
  return rendered;
}

describe("the dialog of Create Ticket", () => {
  test("opens from the heading row, titled Create Ticket, at most 560 px wide, says in fg-muted what the creation does, then shows Title, which takes the focus, Description, CVE ID, and Severity, Not set, without Confidential, then Cancel and Create Ticket", async () => {
    stubTickets({ user: CREATOR });
    const { screen } = await renderList();

    const dialog = await openCreate(screen);

    const text = dialog.getByText(ASSIGNED, { exact: true });
    await expect.element(text).toBeVisible();
    expect(getComputedStyle(text.element()).color).toBe(FG_MUTED);
    expect(dialog.element().getBoundingClientRect().width).toBe(560);
    await expect.element(titleField(dialog)).toHaveValue("");
    await expect
      .element(titleField(dialog))
      .toHaveAccessibleDescription(TITLE_DESCRIPTION);
    await expect.element(descriptionField(dialog)).toHaveValue("");
    await expect
      .element(descriptionField(dialog))
      .toHaveAccessibleDescription(DESCRIPTION_DESCRIPTION);
    await expect.element(cveField(dialog)).toHaveValue("");
    await expect.element(severitySelect(dialog, "Not set")).toBeEnabled();
    expect(confidentialBox(dialog).query()).toBeNull();
    expect(
      dialog
        .getByRole("button")
        .elements()
        .map((button) => button.textContent)
        .slice(-2),
    ).toEqual(["Cancel", "Create Ticket"]);
  });

  test("offers Not set, then the severities in their order, each with its mark", async () => {
    stubTickets({ user: CREATOR });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);

    const options = await openSeverities(dialog);

    const items = options.getByRole("option").elements();
    expect(items.map((option) => option.textContent)).toEqual([
      "Not set",
      "Critical",
      "High",
      "Medium",
      "Low",
      "None",
    ]);
    // The mark of a severity, a dot that is hidden from assistive
    // technologies.
    const marks = items.map((option) =>
      option.querySelector('svg[aria-hidden="true"] circle'),
    );
    expect(marks.map((mark) => mark !== null)).toEqual([
      false,
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(getComputedStyle(marks[2]!).fill).toBe(MARK_HIGH);
  });

  test("puts CVE ID and Severity on one row, each half of the form, 12 px apart, aligned at their tops, and one above the other where the form is narrower than 412 px", async () => {
    stubTickets({ user: CREATOR });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    const boxes = () => ({
      title: titleField(dialog).element().getBoundingClientRect(),
      cve: cveField(dialog).element().getBoundingClientRect(),
      severity: severitySelect(dialog).element().getBoundingClientRect(),
    });

    // To within the rounding of a browser.
    const wide = boxes();
    expect(wide.severity.top).toBeCloseTo(wide.cve.top, 0);
    expect(wide.cve.left).toBeCloseTo(wide.title.left, 0);
    expect(wide.severity.right).toBeCloseTo(wide.title.right, 0);
    expect(wide.severity.left - wide.cve.right).toBeCloseTo(12, 0);
    expect(wide.severity.width).toBeCloseTo(wide.cve.width, 0);

    // The dialog, inside the margin of the window, leaves the form 342 px.
    await page.viewport(414, 896);

    await expect
      .poll(() => boxes().severity.top)
      .toBeGreaterThan(boxes().cve.bottom);
    const narrow = boxes();
    expect(narrow.cve.left).toBeCloseTo(narrow.title.left, 0);
    expect(narrow.severity.left).toBeCloseTo(narrow.title.left, 0);
    expect(narrow.cve.right).toBeCloseTo(narrow.title.right, 0);
    expect(narrow.severity.right).toBeCloseTo(narrow.title.right, 0);
  });
});

describe("the text of Create Ticket", () => {
  test.each([
    [
      "can be the assignee of every Ticket, that it opens assigned to them",
      withEligibility(CREATOR, "all"),
      ASSIGNED,
    ],
    [
      "can be the assignee of the non-confidential Tickets, that it opens assigned to them",
      withEligibility(CREATOR, "non_confidential"),
      ASSIGNED,
    ],
    [
      "can be the assignee of no Ticket, that it opens in New",
      withEligibility(CREATOR, "none"),
      IN_NEW,
    ],
    [
      "has an assignment eligibility that the pinned contract does not list, that it opens in New",
      withEligibility(CREATOR, UNLISTED_ELIGIBILITY),
      IN_NEW,
    ],
  ])("says to a user who %s", async (_, user, text) => {
    stubTickets({ user });
    const { screen } = await renderList();

    const dialog = await openCreate(screen);

    await expect.element(dialog.getByText(text, { exact: true })).toBeVisible();
    expect(
      dialog.getByText(text === ASSIGNED ? IN_NEW : ASSIGNED).query(),
    ).toBeNull();
  });

  test.each([
    [
      "the non-confidential Tickets alone, that a confidential Ticket opens in New",
      "non_confidential",
      IN_NEW,
    ],
    [
      "every Ticket, that a confidential Ticket opens assigned to them",
      "all",
      ASSIGNED,
    ],
  ] as const)(
    "follows Confidential for a user who can be the assignee of %s",
    async (_, eligibility, confidential) => {
      stubTickets({
        user: withEligibility(CONFIDENTIAL_CREATOR, eligibility),
      });
      const { screen } = await renderList();
      const dialog = await openCreate(screen);
      await expect
        .element(dialog.getByText(ASSIGNED, { exact: true }))
        .toBeVisible();

      await toggleConfidential(dialog);

      await expect.element(confidentialBox(dialog)).toBeChecked();
      await expect
        .element(dialog.getByText(confidential, { exact: true }))
        .toBeVisible();

      await toggleConfidential(dialog);

      await expect
        .element(dialog.getByText(ASSIGNED, { exact: true }))
        .toBeVisible();
    },
  );

  test("follows a read of the signed-in user that tells that the user can no longer be the assignee of a Ticket, keeping the input", async () => {
    const { stub } = stubTickets({ user: CREATOR });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");
    await expect
      .element(dialog.getByText(ASSIGNED, { exact: true }))
      .toBeVisible();

    stub.user = withEligibility(CREATOR, "none");
    await returnToForeground();

    await expect
      .element(dialog.getByText(IN_NEW, { exact: true }))
      .toBeVisible();
    expect(dialog.getByText(ASSIGNED).query()).toBeNull();
    await expect
      .element(titleField(dialog))
      .toHaveValue("Fictional embargoed flaw");
  });
});

describe("the checks of Create Ticket", () => {
  test.each([
    ["neither a title nor a CVE ID", "", ""],
    ["a title and a CVE ID of whitespace alone", "   ", " \t "],
  ])(
    "asks at Title for a title or a CVE ID with %s, announced after its label, while the focus stays on Create Ticket, without a request, until Title changes",
    async (_, title, cveId) => {
      const { spy } = stubTickets({ user: CREATOR });
      const { screen } = await renderList();
      const dialog = await openCreate(screen);
      await descriptionField(dialog).fill("A fictional description.");
      if (title !== "") {
        await titleField(dialog).fill(title);
        await cveField(dialog).fill(cveId);
      }

      await submitButton(dialog).click();

      const field = titleField(dialog);
      await expect
        .element(field)
        .toHaveAccessibleDescription(
          `${TITLE_DESCRIPTION} ${MESSAGE_TITLE_OR_CVE}`,
        );
      await expect.element(field).toBeInvalid();
      await expectAnnounced(
        `Title: ${MESSAGE_TITLE_OR_CVE}`,
        submitButton(dialog),
      );
      await expect.element(cveField(dialog)).not.toBeInvalid();
      expect(creations(spy)).toEqual([]);

      await field.fill(`${title}F`);

      await expect
        .element(field)
        .toHaveAccessibleDescription(TITLE_DESCRIPTION);
      await expect.element(field).not.toBeInvalid();
    },
  );

  test("removes the error that asks for a title or a CVE ID once a CVE ID is typed", async () => {
    stubTickets({ user: CREATOR });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    await submitButton(dialog).click();
    await expect.element(titleField(dialog)).toBeInvalid();

    await cveField(dialog).fill("C");

    await expect
      .element(titleField(dialog))
      .toHaveAccessibleDescription(TITLE_DESCRIPTION);
    await expect.element(titleField(dialog)).not.toBeInvalid();
  });

  test.each([
    [
      "Title",
      "a title of more than 256 characters",
      "a".repeat(257),
      `${TITLE_DESCRIPTION} Enter at most 256 characters.`,
      "Title: Enter at most 256 characters.",
    ],
    [
      "Description (optional)",
      "a description of more than 4,096 characters",
      "a".repeat(4097),
      `${DESCRIPTION_DESCRIPTION} Enter at most 4,096 characters.`,
      "Description: Enter at most 4,096 characters.",
    ],
  ])(
    "states at %s the error of %s, announced after its label, while the focus stays on Create Ticket, without a request, until the field changes",
    async (label, _, value, description, words) => {
      const { spy } = stubTickets({ user: CREATOR });
      const { screen } = await renderList();
      const dialog = await openCreate(screen);
      await titleField(dialog).fill("Fictional embargoed flaw");
      const field = dialog.getByRole("textbox", { name: label, exact: true });
      await field.fill(value);

      await submitButton(dialog).click();

      await expect.element(field).toHaveAccessibleDescription(description);
      await expect.element(field).toBeInvalid();
      await expectAnnounced(words, submitButton(dialog));
      expect(creations(spy)).toEqual([]);

      await field.fill(value.slice(0, -1));

      await expect.element(field).not.toBeInvalid();
    },
  );

  test("takes a title of 256 characters and a description of 4,096, counted by code point as Sentinel counts them, and sends them as typed", async () => {
    const { spy } = stubTickets({ user: CREATOR });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    // Each emoji takes two UTF-16 code units.
    const title = "😀".repeat(256);
    const description = "😀".repeat(4096);
    await titleField(dialog).fill(title);
    await descriptionField(dialog).fill(description);

    await submitButton(dialog).click();

    await expect.poll(() => creations(spy)).toEqual([{ title, description }]);
  });

  test.each([
    [
      "a CVE ID of more than 20 characters",
      "CVE-2099-123456789012",
      "Enter at most 20 characters.",
    ],
    ["a text that is not a CVE ID", "2099-1234", MESSAGE_FORMAT],
    [
      "a CVE ID with too few digits, in any letter case and with surrounding whitespace",
      " cve-2099-123 ",
      MESSAGE_FORMAT,
    ],
  ])(
    "states at CVE ID the error of %s, announced after its label, while the focus stays on Create Ticket, without a request, until the field changes",
    async (_, cveId, message) => {
      const { spy } = stubTickets({ user: CREATOR });
      const { screen } = await renderList();
      const dialog = await openCreate(screen);
      await cveField(dialog).fill(cveId);

      await submitButton(dialog).click();

      const field = cveField(dialog);
      await expect.element(field).toHaveAccessibleDescription(message);
      await expect.element(field).toBeInvalid();
      await expectAnnounced(`CVE ID: ${message}`, submitButton(dialog));
      // A CVE ID was entered, so Title has no error.
      await expect.element(titleField(dialog)).not.toBeInvalid();
      expect(creations(spy)).toEqual([]);

      await field.fill(`${cveId}9`);

      await expect.element(field).not.toHaveAccessibleDescription();
      await expect.element(field).not.toBeInvalid();
    },
  );

  test("shows each error at its field, announced each after its label, in the order of the form, while the focus stays on Create Ticket", async () => {
    const { spy } = stubTickets({ user: CREATOR });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");
    await descriptionField(dialog).fill("a".repeat(4097));
    await cveField(dialog).fill("2099-1234");

    await submitButton(dialog).click();

    await expect.element(descriptionField(dialog)).toBeInvalid();
    await expect
      .element(cveField(dialog))
      .toHaveAccessibleDescription(MESSAGE_FORMAT);
    await expect.element(titleField(dialog)).not.toBeInvalid();
    await expectAnnounced(
      `Description: Enter at most 4,096 characters. CVE ID: ${MESSAGE_FORMAT}`,
      submitButton(dialog),
    );
    expect(creations(spy)).toEqual([]);
  });

  test("announces the errors of each submission that fails, and not again as an error goes while the user types in another field, which keeps the focus", async () => {
    const { spy } = stubTickets({ user: CREATOR });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    const description = "a".repeat(4097);
    const words = `Title: ${MESSAGE_TITLE_OR_CVE} Description: Enter at most 4,096 characters.`;
    await descriptionField(dialog).fill(description);
    await submitButton(dialog).click();
    await expect.element(titleField(dialog)).toBeInvalid();
    await expect.element(descriptionField(dialog)).toBeInvalid();
    await expectAnnounced(words, submitButton(dialog));
    const announced = announcementNode(words);

    // The first character of the CVE ID removes the error at Title, which
    // asks for a title or a CVE ID, while Description keeps its own.
    await cveField(dialog).click();
    await userEvent.keyboard("CVE-2099-1234");

    await expect.element(cveField(dialog)).toHaveValue("CVE-2099-1234");
    await expect.element(titleField(dialog)).not.toBeInvalid();
    await expect.element(descriptionField(dialog)).toBeInvalid();
    await expect.element(descriptionField(dialog)).toHaveValue(description);
    await nextFrames();
    expect(document.activeElement).toBe(cveField(dialog).element());
    expect(announcementNode(words)).toBe(announced);

    // The next submission that fails announces its errors.
    await submitButton(dialog).click();

    await expect.element(descriptionField(dialog)).toBeInvalid();
    await expect.element(cveField(dialog)).not.toBeInvalid();
    await expectAnnounced(
      "Description: Enter at most 4,096 characters.",
      submitButton(dialog),
    );
    expect(creations(spy)).toEqual([]);
  });

  test("keeps the error of the length of Title when CVE ID changes, which removes the error of CVE ID", async () => {
    stubTickets({ user: CREATOR });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("a".repeat(257));
    await cveField(dialog).fill("2099-1234");
    await submitButton(dialog).click();
    await expect.element(cveField(dialog)).toBeInvalid();
    await expectAnnounced(
      `Title: Enter at most 256 characters. CVE ID: ${MESSAGE_FORMAT}`,
      submitButton(dialog),
    );

    await cveField(dialog).fill("CVE-2099-1234");

    await expect.element(cveField(dialog)).not.toBeInvalid();
    await expect
      .element(titleField(dialog))
      .toHaveAccessibleDescription(
        `${TITLE_DESCRIPTION} Enter at most 256 characters.`,
      );
  });
});

describe("the request of Create Ticket", () => {
  test("sends the title and the description as typed, without the members that the user did not enter, opens the screen of the new Ticket as a new entry of the browser history without a message, and reads no CVE again", async () => {
    const { spy } = stubTickets({ user: CREATOR, ticket: newTicketScreen });
    const { router, screen } = await renderList();
    // The user saw the CVE before, which waits in the cache.
    client.setQueryData(getGetCveQueryKey("CVE-2099-0012"), {
      data: { ...fictionalCve(), ticket: null },
    });
    const dialog = await openCreate(screen);
    await titleField(dialog).fill(" Fictional embargoed flaw ");
    await descriptionField(dialog).fill(
      "Reported by a fictional researcher.\nDiscussed on a fictional list. ",
    );

    await submitButton(dialog).click();

    await expect.element(heading(screen, "SNTL-42")).toBeVisible();
    expect(router.state.location.pathname).toBe("/tickets/SNTL-42");
    expect(router.history.length).toBe(2);
    expect(creations(spy)).toEqual([
      {
        title: " Fictional embargoed flaw ",
        description:
          "Reported by a fictional researcher.\nDiscussed on a fictional list. ",
      },
    ]);
    expect(createDialog(screen).query()).toBeNull();
    await nextFrames();
    expect(screen.getByText(/Ticket created\./).query()).toBeNull();
    expect(invalidated(getGetCveQueryKey("CVE-2099-0012"))).toBe(false);
  });

  test("sends the CVE ID in capitals without its surrounding whitespace, without a severity chosen before it, and without a title or a description of whitespace alone", async () => {
    const { spy } = stubTickets({ user: CREATOR });
    const { router, screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("   ");
    await descriptionField(dialog).fill(" \n ");
    await chooseSeverity(dialog, "High");
    await cveField(dialog).fill(" cve-2099-0012 ");

    await submitButton(dialog).click();

    await expect
      .poll(() => router.state.location.pathname)
      .toBe("/tickets/SNTL-42");
    expect(creations(spy)).toEqual([{ cve_id: "CVE-2099-0012" }]);
  });

  test("sends the severity chosen without a CVE ID", async () => {
    const { spy } = stubTickets({ user: CREATOR });
    const { router, screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");
    await chooseSeverity(dialog, "Critical");
    await expect.element(severitySelect(dialog, "Critical")).toBeVisible();

    await submitButton(dialog).click();

    await expect
      .poll(() => router.state.location.pathname)
      .toBe("/tickets/SNTL-42");
    expect(creations(spy)).toEqual([
      { title: "Fictional embargoed flaw", severity: "critical" },
    ]);
  });

  test("sends a title without a CVE ID of whitespace alone, which counts as none, and with the severity chosen", async () => {
    const { spy } = stubTickets({ user: CREATOR });
    const { router, screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");
    await cveField(dialog).fill(" \t ");
    await chooseSeverity(dialog, "Low");
    await expect.element(severitySelect(dialog, "Low")).toBeEnabled();

    await submitButton(dialog).click();

    await expect
      .poll(() => router.state.location.pathname)
      .toBe("/tickets/SNTL-42");
    expect(creations(spy)).toEqual([
      { title: "Fictional embargoed flaw", severity: "low" },
    ]);
  });

  test.each([
    ["is_confidential: true while Confidential is checked", 1, true],
    ["no is_confidential while Confidential is not checked", 2, false],
  ])("sends %s", async (_, presses, confidential) => {
    const { spy } = stubTickets({ user: CONFIDENTIAL_CREATOR });
    const { router, screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");
    for (let press = 0; press < presses; press += 1) {
      await toggleConfidential(dialog);
    }
    if (confidential) {
      await expect.element(confidentialBox(dialog)).toBeChecked();
    } else {
      await expect.element(confidentialBox(dialog)).not.toBeChecked();
    }

    await submitButton(dialog).click();

    await expect
      .poll(() => router.state.location.pathname)
      .toBe("/tickets/SNTL-42");
    expect(creations(spy)).toEqual([
      {
        title: "Fictional embargoed flaw",
        ...(confidential ? { is_confidential: true } : {}),
      },
    ]);
  });

  test("reads again the Tickets of the list, the counts of the views and of the attention summary, and the CVE that it sent, once Sentinel creates the Ticket", async () => {
    const { spy } = stubTickets({ user: CREATOR });
    const { router, screen } = await renderList();
    const readsOf = () => ({
      list: queriesOf(spy, "list").filter((query) => query === ALL_PAGE).length,
      view: queriesOf(spy, "count").filter(
        (query) => query === countQuery(FILTERS.New),
      ).length,
      summary: queriesOf(spy, "count").filter(
        (query) => query === countQuery(ATTENTION["Active P1"]),
      ).length,
    });
    const before = readsOf();
    // The user saw the CVE before, which waits in the cache.
    client.setQueryData(getGetCveQueryKey("CVE-2099-0012"), {
      data: { ...fictionalCve(), ticket: null },
    });
    const dialog = await openCreate(screen);
    await cveField(dialog).fill("CVE-2099-0012");

    await submitButton(dialog).click();

    await expect
      .poll(() => router.state.location.pathname)
      .toBe("/tickets/SNTL-42");
    await expect.poll(() => readsOf().list).toBe(before.list + 1);
    await expect.poll(() => readsOf().view).toBe(before.view + 1);
    await expect.poll(() => readsOf().summary).toBe(before.summary + 1);
    expect(invalidated(getGetCveQueryKey("CVE-2099-0012"))).toBe(true);
  });
});

describe("Severity of Create Ticket", () => {
  test("is disabled and shows From the CVE while CVE ID holds text other than whitespace, and shows the severity chosen again once CVE ID holds none", async () => {
    stubTickets({ user: CREATOR });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    await chooseSeverity(dialog, "High");

    await cveField(dialog).fill("C");

    await expect.element(severitySelect(dialog, "From the CVE")).toBeDisabled();

    await cveField(dialog).fill("   ");

    await expect.element(severitySelect(dialog, "High")).toBeEnabled();
  });
});

describe("Confidential of Create Ticket", () => {
  test("shows to a user who holds manage_confidentiality, not checked, named by its label, with lock after it, and read with its meaning", async () => {
    stubTickets({ user: CONFIDENTIAL_CREATOR });
    const { screen } = await renderList();

    const dialog = await openCreate(screen);

    const box = confidentialBox(dialog);
    await expect.element(box).not.toBeChecked();
    await expect.element(box).toHaveAccessibleDescription(CONFIDENTIAL_MEANING);
    const label = dialog.getByText("Confidential", { exact: true }).element();
    const lock = label.querySelector('svg[aria-hidden="true"]');
    const text = document.createRange();
    text.selectNodeContents(label.firstChild!);
    expect(lock?.getBoundingClientRect().left).toBeGreaterThan(
      text.getBoundingClientRect().right,
    );
  });

  test("stays checked while the dialog is open when a read of the signed-in user takes manage_confidentiality away, and is sent, which Sentinel refuses", async () => {
    const { stub, spy } = stubTickets({
      user: CONFIDENTIAL_CREATOR,
      create: () => errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION"),
    });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");
    await toggleConfidential(dialog);
    await expect.element(confidentialBox(dialog)).toBeChecked();
    // The Embargo view, which shows to the same users, behind the dialog.
    const embargo = screen.getByRole("tab", {
      name: /^Embargo/,
      includeHidden: true,
    });
    await expect.element(embargo).toBeInTheDocument();

    stub.user = CREATOR;
    await returnToForeground();

    await expect.element(embargo).not.toBeInTheDocument();
    await expect.element(confidentialBox(dialog)).toBeChecked();
    await submitButton(dialog).click();
    await expect
      .element(dialog.getByText(MESSAGE_FORBIDDEN, { exact: true }))
      .toBeVisible();
    expect(creations(spy)).toEqual([
      { title: "Fictional embargoed flaw", is_confidential: true },
    ]);
  });

  test("does not show while the dialog is open when a read of the signed-in user gives manage_confidentiality", async () => {
    const { stub } = stubTickets({ user: CREATOR });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);

    stub.user = CONFIDENTIAL_CREATOR;
    await returnToForeground();

    await expect
      .element(
        screen.getByRole("tab", { name: /^Embargo/, includeHidden: true }),
      )
      .toBeInTheDocument();
    await nextFrames();
    expect(confidentialBox(dialog).query()).toBeNull();
  });
});

describe("a failure of Create Ticket", () => {
  test("shows 409 TICKET_CVE_CONFLICT at CVE ID, naming the Ticket that holds the CVE as a link to its screen, announced after its label, while the focus stays on Create Ticket, until the input changes, and reads again the Tickets of the list and the CVE", async () => {
    const { spy } = stubTickets({
      user: CREATOR,
      create: () => conflict("SNTL-12"),
    });
    const { screen } = await renderList();
    const reads = () =>
      queriesOf(spy, "list").filter((query) => query === ALL_PAGE).length;
    const before = reads();
    client.setQueryData(getGetCveQueryKey("CVE-2099-0012"), {
      data: { ...fictionalCve(), ticket: null },
    });
    const dialog = await openCreate(screen);
    await cveField(dialog).fill("CVE-2099-0012");

    await submitButton(dialog).click();

    const field = cveField(dialog);
    await expect
      .element(field)
      .toHaveAccessibleDescription(
        "CVE-2099-0012 is already the CVE of SNTL-12.",
      );
    await expectAnnounced(
      "CVE ID: CVE-2099-0012 is already the CVE of SNTL-12.",
      submitButton(dialog),
    );
    await expect.element(field).toHaveValue("CVE-2099-0012");
    const link = dialog.getByRole("link", { name: "SNTL-12", exact: true });
    await expect.element(link).toHaveAttribute("href", "/tickets/SNTL-12");
    // Whatever its outcome, the screen reads again what it affects.
    await expect.poll(reads).toBe(before + 1);
    expect(invalidated(getGetCveQueryKey("CVE-2099-0012"))).toBe(true);

    await field.fill("CVE-2099-00123");

    await expect.element(link).not.toBeInTheDocument();
    await expect.element(field).not.toBeInvalid();
  });

  test.each([
    ["without the Ticket", undefined],
    ["with a Ticket that is not in the form SNTL-{n}", "SNTL-012"],
    ["with a Ticket that is not text", 12],
  ])(
    "shows 409 TICKET_CVE_CONFLICT %s at CVE ID as the CVE of another Ticket, without a link",
    async (_, existing) => {
      stubTickets({ user: CREATOR, create: () => conflict(existing) });
      const { screen } = await renderList();
      const dialog = await openCreate(screen);
      await cveField(dialog).fill("CVE-2099-0012");

      await submitButton(dialog).click();

      await expect
        .element(cveField(dialog))
        .toHaveAccessibleDescription(
          "CVE-2099-0012 is already the CVE of another Ticket.",
        );
      expect(dialog.getByRole("link").query()).toBeNull();
    },
  );

  test.each([
    [
      "422 CVE_INVALID_FORMAT",
      () => errorResponse(422, "CVE_INVALID_FORMAT"),
      "CVE ID (optional)",
      MESSAGE_FORMAT,
      `CVE ID: ${MESSAGE_FORMAT}`,
    ],
    [
      "a field error of a VALIDATION_ERROR for cve_id",
      () => validationError([["body", "cve_id"]]),
      "CVE ID (optional)",
      MESSAGE_INVALID,
      `CVE ID: ${MESSAGE_INVALID}`,
    ],
    [
      "a field error of a VALIDATION_ERROR for title",
      () => validationError([["body", "title"]]),
      "Title",
      `${TITLE_DESCRIPTION} ${MESSAGE_INVALID}`,
      `Title: ${MESSAGE_INVALID}`,
    ],
    [
      "a field error of a VALIDATION_ERROR for description",
      () => validationError([["body", "description"]]),
      "Description (optional)",
      `${DESCRIPTION_DESCRIPTION} ${MESSAGE_INVALID}`,
      `Description: ${MESSAGE_INVALID}`,
    ],
  ])(
    "shows %s at its field, announced after its label, while the focus stays on Create Ticket, keeping the input, until the field changes",
    async (_, failure, label, description, words) => {
      stubTickets({ user: CREATOR, create: failure });
      const { screen } = await renderList();
      const dialog = await openCreate(screen);
      await titleField(dialog).fill("Fictional embargoed flaw");
      await descriptionField(dialog).fill("A fictional description.");
      await cveField(dialog).fill("CVE-2099-0012");

      await submitButton(dialog).click();

      const field = dialog.getByRole("textbox", { name: label, exact: true });
      await expect.element(field).toHaveAccessibleDescription(description);
      await expect.element(field).toBeInvalid();
      await expectAnnounced(words, submitButton(dialog));
      expect(
        dialog
          .getByRole("textbox")
          .elements()
          .filter((element) => element.getAttribute("aria-invalid") === "true"),
      ).toHaveLength(1);
      await expect
        .element(titleField(dialog))
        .toHaveValue("Fictional embargoed flaw");
      await expect
        .element(descriptionField(dialog))
        .toHaveValue("A fictional description.");
      await expect.element(cveField(dialog)).toHaveValue("CVE-2099-0012");

      await field.click();
      await userEvent.keyboard("{End}1");

      await expect.element(field).not.toBeInvalid();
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
      "a VALIDATION_ERROR of a member that the form does not have, as an error",
      () => validationError([["body", "coordinated_release_at"]]),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "403 AUTH_INSUFFICIENT_PERMISSION, as an error",
      () => errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION"),
      MESSAGE_FORBIDDEN,
      "danger",
      false,
    ],
    [
      "a network failure, as a warning",
      () => Promise.reject(new TypeError("Failed to fetch")),
      MESSAGE_UNCONFIRMED,
      "warning",
      false,
    ],
    [
      "a 500, as a warning with its reference",
      () => errorResponse(500, "INTERNAL_ERROR"),
      MESSAGE_UNCONFIRMED,
      "warning",
      true,
    ],
    [
      "409 TICKET_SEVERITY_DERIVED, which has no presentation of its own, as an error",
      () => errorResponse(409, "TICKET_SEVERITY_DERIVED"),
      MESSAGE_CONFLICT,
      "danger",
      false,
    ],
    [
      "422 TICKET_COORDINATED_RELEASE_BEFORE_CREATION, which has no presentation of its own, as an error",
      () => errorResponse(422, "TICKET_COORDINATED_RELEASE_BEFORE_CREATION"),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "409 TICKET_CVE_CONFLICT of a request without a CVE ID, by its status, as an error",
      () => conflict("SNTL-12"),
      MESSAGE_CONFLICT,
      "danger",
      false,
    ],
    [
      "a status and a code that the pinned contract does not list, as an error",
      () => errorResponse(418, "FICTIONAL_CODE"),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
  ])(
    "shows %s at the top of the form, not in the message area, announced with its reference, while the focus stays on Create Ticket, keeps the input, and stays open",
    async (_, failure, message, tone, referenced) => {
      stubTickets({ user: CREATOR, create: failure });
      const { screen } = await renderList();
      const dialog = await openCreate(screen);
      await titleField(dialog).fill("Fictional embargoed flaw");

      await submitButton(dialog).click();

      const error = dialog.getByText(message, { exact: true });
      await expect.element(error).toBeVisible();
      expect(backgroundBehind(error.element())).toBe(MESSAGE_TONES[tone]);
      await expectAnnounced(
        referenced ? `${message} ${REFERENCE}` : message,
        submitButton(dialog),
      );
      // The message area, behind the dialog, shows no message.
      await nextFrames();
      expect(
        screen
          .getByRole("region", {
            name: "Messages",
            exact: true,
            includeHidden: true,
          })
          .query(),
      ).toBeNull();
      expect(error.element().getBoundingClientRect().bottom).toBeLessThan(
        titleField(dialog).element().getBoundingClientRect().top,
      );
      if (referenced) {
        await expect
          .element(dialog.getByText(REFERENCE, { exact: true }))
          .toBeVisible();
      } else {
        expect(dialog.getByText(/^Reference:/).query()).toBeNull();
      }
      await expect
        .element(titleField(dialog))
        .toHaveValue("Fictional embargoed flaw");
      await expect.element(titleField(dialog)).not.toBeInvalid();
      await expect
        .element(submitButton(dialog))
        .not.toHaveAttribute("aria-disabled");
    },
  );

  test("shows the error of a field and of the form for a VALIDATION_ERROR with an error of another member, and announces both, while the focus stays on Create Ticket", async () => {
    stubTickets({
      user: CREATOR,
      create: () =>
        validationError([
          ["body", "title"],
          ["body", "fictional_member"],
        ]),
    });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");

    await submitButton(dialog).click();

    const error = dialog.getByText(MESSAGE_NOT_ACCEPTED, { exact: true });
    await expect.element(error).toBeVisible();
    await expect
      .element(titleField(dialog))
      .toHaveAccessibleDescription(`${TITLE_DESCRIPTION} ${MESSAGE_INVALID}`);
    await expectAnnounced(MESSAGE_NOT_ACCEPTED, submitButton(dialog));
    await expectAnnounced(`Title: ${MESSAGE_INVALID}`, submitButton(dialog));
  });

  test("announces the errors of a VALIDATION_ERROR at two fields each after its label, in the order of the form, while the focus stays on Create Ticket, and not again as the user corrects the second", async () => {
    stubTickets({
      user: CREATOR,
      create: () =>
        validationError([
          ["body", "title"],
          ["body", "description"],
        ]),
    });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");
    await descriptionField(dialog).fill("A fictional description.");
    await submitButton(dialog).click();
    await expect.element(titleField(dialog)).toBeInvalid();
    await expect.element(descriptionField(dialog)).toBeInvalid();
    const words = `Title: ${MESSAGE_INVALID} Description: ${MESSAGE_INVALID}`;
    await expectAnnounced(words, submitButton(dialog));
    const announced = announcementNode(words);

    // The first character typed removes the error of Description.
    await descriptionField(dialog).click();
    await userEvent.keyboard("{End} Corrected.");

    await expect
      .element(descriptionField(dialog))
      .toHaveValue("A fictional description. Corrected.");
    await expect.element(descriptionField(dialog)).toHaveFocus();
    await expect.element(descriptionField(dialog)).not.toBeInvalid();
    await expect.element(titleField(dialog)).toBeInvalid();
    await expect
      .element(titleField(dialog))
      .toHaveValue("Fictional embargoed flaw");
    await nextFrames();
    expect(announcementNode(words)).toBe(announced);
    expect(timesAnnounced(`Title: ${MESSAGE_INVALID}`)).toBe(0);
  });

  test("leaves an answer that the UI cannot show to the page of a failure of the UI", async () => {
    // The answer of a later release that lacks the Ticket, whose screen the
    // dialog cannot open.
    stubTickets({ user: CREATOR, create: () => jsonResponse(201, {}) });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");

    await submitButton(dialog).click();

    await expect.element(heading(screen, "Something went wrong")).toBeVisible();
  });
});

describe("while Create Ticket is in progress", () => {
  test("is busy, with its fields read-only and its severity unchanged, sends one request, cannot be closed with Cancel or Escape, and opens the new Ticket once Sentinel creates it", async () => {
    const response = later();
    const { spy } = stubTickets({
      user: CONFIDENTIAL_CREATOR,
      create: () => response.promise,
    });
    const { router, screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");
    await toggleConfidential(dialog);
    await expect.element(confidentialBox(dialog)).toBeChecked();
    await chooseSeverity(dialog, "High");
    await expect.element(severitySelect(dialog, "High")).toBeVisible();

    await submitButton(dialog).click();

    await expect
      .element(submitButton(dialog))
      .toHaveAttribute("aria-disabled", "true");
    await expect.element(cancelButton(dialog)).toBeDisabled();
    await expect.element(titleField(dialog)).toHaveAttribute("readonly");
    await expect.element(descriptionField(dialog)).toHaveAttribute("readonly");
    await expect.element(cveField(dialog)).toHaveAttribute("readonly");
    await chooseSeverity(dialog, "Low");
    await expect.element(severitySelect(dialog, "High")).toBeVisible();
    await toggleConfidential(dialog);
    await submitButton(dialog).click({ force: true });
    await userEvent.keyboard("{Escape}");
    await nextFrames();
    await expect.element(dialog).toBeVisible();
    expect(discardDialog(screen).query()).toBeNull();
    await expect.element(confidentialBox(dialog)).toBeChecked();
    expect(creations(spy)).toHaveLength(1);

    response.resolve(createdTicket());

    await expect.element(dialog).not.toBeInTheDocument();
    await expect
      .poll(() => router.state.location.pathname)
      .toBe("/tickets/SNTL-42");
  });
});

describe("leaving Create Ticket", () => {
  test.each(["Cancel", "Escape"])(
    "closes on %s at once without input, and returns the focus to Create Ticket",
    async (way) => {
      stubTickets({ user: CREATOR });
      const { screen } = await renderList();
      const dialog = await openCreate(screen);

      if (way === "Escape") {
        await userEvent.keyboard("{Escape}");
      } else {
        await cancelButton(dialog).click();
      }

      await expect.element(dialog).not.toBeInTheDocument();
      expect(discardDialog(screen).query()).toBeNull();
      await expect.element(createButton(screen)).toHaveFocus();
    },
  );

  test("closes at once with whitespace alone in its fields", async () => {
    stubTickets({ user: CREATOR });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("  ");
    await descriptionField(dialog).fill(" \n ");
    await cveField(dialog).fill(" ");

    await userEvent.keyboard("{Escape}");

    await expect.element(dialog).not.toBeInTheDocument();
    expect(discardDialog(screen).query()).toBeNull();
  });

  test.each([
    [
      "a title",
      async (dialog: Locator) => {
        await titleField(dialog).fill("Fictional embargoed flaw");
      },
    ],
    [
      "a description",
      async (dialog: Locator) => {
        await descriptionField(dialog).fill("A fictional description.");
      },
    ],
    [
      "a CVE ID",
      async (dialog: Locator) => {
        await cveField(dialog).fill("CVE-2099-0012");
      },
    ],
    [
      "a severity",
      async (dialog: Locator) => {
        await chooseSeverity(dialog, "Low");
      },
    ],
    [
      "Confidential checked",
      async (dialog: Locator) => {
        await toggleConfidential(dialog);
        await expect.element(confidentialBox(dialog)).toBeChecked();
      },
    ],
  ])(
    "asks before Cancel or Escape discards %s, saying that the Ticket isn't created, keeps the input on Keep editing, and closes on Discard, returning the focus to Create Ticket",
    async (_, enter) => {
      const { spy } = stubTickets({ user: CONFIDENTIAL_CREATOR });
      const { screen } = await renderList();
      const dialog = await openCreate(screen);
      await enter(dialog);

      await cancelButton(dialog).click();

      const discard = discardDialog(screen);
      const keep = discard.getByRole("button", { name: "Keep editing" });
      await expect.element(keep).toHaveFocus();
      await expect
        .element(discard.getByText(DISCARD_CONSEQUENCE, { exact: true }))
        .toBeVisible();
      await keep.click();
      await expect.element(discard).not.toBeInTheDocument();
      await expect.element(dialog).toBeVisible();

      titleField(dialog).element().focus();
      await userEvent.keyboard("{Escape}");
      await expect.element(discard).toBeVisible();
      await discard
        .getByRole("button", { name: "Discard", exact: true })
        .click();

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(createButton(screen)).toHaveFocus();
      expect(creations(spy)).toEqual([]);
      // The dialog opens again without the input.
      const again = await openCreate(screen);
      await expect.element(titleField(again)).toHaveValue("");
      await expect.element(descriptionField(again)).toHaveValue("");
      await expect.element(cveField(again)).toHaveValue("");
      await expect.element(severitySelect(again, "Not set")).toBeEnabled();
      await expect.element(confidentialBox(again)).not.toBeChecked();
    },
  );

  test.each<[string, () => Response | Promise<Response>, string, string]>([
    [
      "a network failure, which Sentinel did not confirm, that Sentinel may have created the Ticket",
      () => Promise.reject(new TypeError("Failed to fetch")),
      MESSAGE_UNCONFIRMED,
      DISCARD_MAY_EXIST,
    ],
    [
      "a 500, which Sentinel did not confirm, that Sentinel may have created the Ticket",
      () => errorResponse(500, "INTERNAL_ERROR"),
      MESSAGE_UNCONFIRMED,
      DISCARD_MAY_EXIST,
    ],
    [
      "403 AUTH_INSUFFICIENT_PERMISSION, that the Ticket isn't created",
      () => errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION"),
      MESSAGE_FORBIDDEN,
      DISCARD_CONSEQUENCE,
    ],
    [
      "a field error of a VALIDATION_ERROR for title, that the Ticket isn't created",
      () => validationError([["body", "title"]]),
      MESSAGE_INVALID,
      DISCARD_CONSEQUENCE,
    ],
  ])(
    "asks before Cancel discards the input after %s",
    async (_, failure, message, consequence) => {
      stubTickets({ user: CREATOR, create: failure });
      const { screen } = await renderList();
      const dialog = await openCreate(screen);
      await titleField(dialog).fill("Fictional embargoed flaw");
      await submitButton(dialog).click();
      await expect
        .element(dialog.getByText(message, { exact: true }))
        .toBeVisible();

      await cancelButton(dialog).click();

      const discard = discardDialog(screen);
      await expect
        .element(discard.getByText(consequence, { exact: true }))
        .toBeVisible();
      expect(
        discard
          .getByText(
            consequence === DISCARD_MAY_EXIST
              ? DISCARD_CONSEQUENCE
              : DISCARD_MAY_EXIST,
            { exact: true },
          )
          .query(),
      ).toBeNull();
    },
  );

  test("asks, after a creation that Sentinel did not confirm, whether Sentinel may have created the Ticket, also after a later attempt that fails otherwise", async () => {
    let attempts = 0;
    stubTickets({
      user: CREATOR,
      create: () => {
        attempts += 1;
        return attempts === 1
          ? Promise.reject(new TypeError("Failed to fetch"))
          : errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION");
      },
    });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");
    await submitButton(dialog).click();
    await expect
      .element(dialog.getByText(MESSAGE_UNCONFIRMED, { exact: true }))
      .toBeVisible();
    await submitButton(dialog).click();
    await expect
      .element(dialog.getByText(MESSAGE_FORBIDDEN, { exact: true }))
      .toBeVisible();

    await cancelButton(dialog).click();

    await expect
      .element(
        discardDialog(screen).getByText(DISCARD_MAY_EXIST, { exact: true }),
      )
      .toBeVisible();
    expect(attempts).toBe(2);
  });

  test("asks before a navigation discards the input, keeping the Ticket list, and leaves on Discard", async () => {
    stubTickets({ user: CREATOR });
    const { router, screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");

    router.history.push("/my-packages");

    const discard = discardDialog(screen);
    await expect
      .element(discard.getByText(DISCARD_CONSEQUENCE, { exact: true }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/tickets");
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect.element(heading(screen, "Not found")).toBeVisible();
    expect(router.state.location.pathname).toBe("/my-packages");
    expect(dialog.query()).toBeNull();
  });

  test("stays open with its input, without Create Ticket of the heading row, when a read of the signed-in user takes create_ticket away, and moves the focus to the screen's heading once it closes", async () => {
    const { stub } = stubTickets({ user: CREATOR });
    const { screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");
    // Create Ticket of the heading row, behind the dialog.
    const opener = screen
      .getByRole("main", { includeHidden: true })
      .getByRole("button", {
        name: "Create Ticket",
        exact: true,
        includeHidden: true,
      });
    await expect.element(opener).toBeInTheDocument();

    // A user without create_ticket who holds manage_confidentiality, whose
    // Embargo view tells that the read of the signed-in user has arrived.
    stub.user = EMBARGO_ANALYST;
    await returnToForeground();

    await expect
      .element(
        screen.getByRole("tab", {
          name: /^Embargo/,
          includeHidden: true,
        }),
      )
      .toBeInTheDocument();
    await expect.element(opener).not.toBeInTheDocument();
    await expect.element(dialog).toBeVisible();
    await expect
      .element(titleField(dialog))
      .toHaveValue("Fictional embargoed flaw");
    await cancelButton(dialog).click();
    await discardDialog(screen)
      .getByRole("button", { name: "Discard", exact: true })
      .click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(heading(screen, "Tickets")).toHaveFocus();
  });
});

describe("the outcome of Create Ticket after the user left the Ticket list", () => {
  test("shows in the message area that the Ticket was created, the new Ticket as a link to its screen, without opening it, and the navigation asks nothing", async () => {
    const response = later();
    stubTickets({ user: CREATOR, create: () => response.promise });
    const { router, screen } = await renderList();
    const dialog = await openCreate(screen);
    await titleField(dialog).fill("Fictional embargoed flaw");
    await submitButton(dialog).click();
    await expect
      .element(submitButton(dialog))
      .toHaveAttribute("aria-disabled", "true");

    await router.navigate({ to: "/my-packages" });
    await expect.element(heading(screen, "Not found")).toBeVisible();
    expect(discardDialog(screen).query()).toBeNull();
    response.resolve(createdTicket());

    const message = areaMessage(screen, "SNTL-42: Ticket created.");
    await expect.element(message).toBeVisible();
    expect(
      backgroundBehind(
        message.getByText("Ticket created.", { exact: false }).element(),
      ),
    ).toBe(MESSAGE_TONES.success);
    await expect
      .element(message.getByRole("link", { name: "SNTL-42", exact: true }))
      .toHaveAttribute("href", "/tickets/SNTL-42");
    expect(router.state.location.pathname).toBe("/my-packages");
  });

  test.each<
    [
      string,
      string,
      () => Response | Promise<Response>,
      string,
      keyof typeof MESSAGE_TONES,
      boolean,
    ]
  >([
    [
      "409 TICKET_CVE_CONFLICT, as an error that names the Ticket that holds the CVE without a link",
      "CVE-2099-0012",
      () => conflict("SNTL-12"),
      "Create Ticket: CVE-2099-0012 is already the CVE of SNTL-12.",
      "danger",
      false,
    ],
    [
      "a 503 of a request without a CVE ID, as a warning with its reference",
      "",
      () => errorResponse(503, "FICTIONAL_UNAVAILABLE"),
      `Create Ticket: ${MESSAGE_UNCONFIRMED}`,
      "warning",
      true,
    ],
  ])(
    "shows in the message area %s",
    async (_, cveId, failure, words, tone, referenced) => {
      const response = later();
      stubTickets({ user: CREATOR, create: () => response.promise });
      const { router, screen } = await renderList();
      const dialog = await openCreate(screen);
      await titleField(dialog).fill("Fictional embargoed flaw");
      if (cveId !== "") {
        await cveField(dialog).fill(cveId);
      }
      await submitButton(dialog).click();
      await expect
        .element(submitButton(dialog))
        .toHaveAttribute("aria-disabled", "true");

      await router.navigate({ to: "/my-packages" });
      await expect.element(heading(screen, "Not found")).toBeVisible();
      response.resolve(await failure());

      const message = screen.getByRole("main").getByText(words, {
        exact: true,
      });
      await expect.element(message).toBeVisible();
      expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES[tone]);
      expect(screen.getByRole("link", { name: "SNTL-12" }).query()).toBeNull();
      if (referenced) {
        await expect
          .element(screen.getByRole("main").getByText(REFERENCE))
          .toBeVisible();
      }
    },
  );
});
