import type { Locator, Page, Request } from "@playwright/test";
import {
  DATASET_PASSWORD,
  expect,
  expectAccessible,
  expectScreenshot,
  signIn,
  submitSignIn,
  test,
  withFixedDates,
} from "./fixtures";

// The Ticket screen (docs/screens/ticket.md), against a backend loaded with
// Sentinel's example dataset, whose Tickets, CVEs, references, users, and
// roles the tests rely on as loaded (Sentinel
// docs/features/platform/example-dataset.md, Users; CVEs; Tickets; Aged
// Tickets; Embargoes; Priorities; References), except a test tagged
// @changes-data, which changes data of its own (docs/conventions.md,
// End-to-End Tests).

// The level-one heading of the screen.
function heading(page: Page, name: string) {
  return page.getByRole("heading", { level: 1, name, exact: true });
}

// A part of the main column or a section of the side column, by the name of
// its heading.
function part(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}

// The terms of the details, in their order.
function detailTerms(page: Page) {
  return part(page, "Details").getByRole("term");
}

// The value of a field of a part, by its term: the definition of the same
// rank as the term, as each term has one.
async function valueOf(page: Page, name: string, term: string) {
  const terms = await part(page, name).getByRole("term").allTextContents();
  const index = terms.indexOf(term);
  expect(index, `the term ${term} of ${name}`).toBeGreaterThanOrEqual(0);
  return part(page, name).getByRole("definition").nth(index);
}

// The value of a field of the details, by its term.
function detail(page: Page, term: string) {
  return valueOf(page, "Details", term);
}

// The table of the CVSS assessments.
function cvssTable(page: Page) {
  return part(page, "CVSS assessments").getByRole("grid", {
    name: "CVSS assessments",
  });
}

// The sources of the CVE, the last section of the side column.
function sources(page: Page) {
  return part(page, "Sources of the CVE");
}

// Waits until the sources of the CVE, which the screen reads on their own,
// have arrived.
async function expectSources(page: Page) {
  await expect(sources(page).getByRole("listitem").first()).toBeVisible();
}

// Waits until every read of Overview has arrived and shows in its part: the
// duplicates of a Ticket that is not a duplicate, the CVSS assessments and
// the sources of a Ticket with a CVE, and the participants. Each moves what
// follows it as it arrives, and only then, at a URL with an anchor, does the
// page show the target of the anchor, once (docs/design-system.md, Main
// Content), which moves the parts again: so a test waits for it before it
// points at an element of the tab or takes a reference screenshot of it
// (docs/conventions.md, End-to-End Tests). The work of a maintainer, which
// marks tracks, is waited for by the test that relies on it.
async function expectOverviewShown(page: Page) {
  await expect(part(page, "Details")).toBeVisible();
  if ((await detailTerms(page).allTextContents()).includes("Duplicates")) {
    await expect(await detail(page, "Duplicates")).toHaveText(
      /^(?:None|SNTL-\d+)/,
    );
  }
  const cvss = part(page, "CVSS assessments");
  if ((await cvss.count()) > 0) {
    await expect(
      cvssTable(page).or(
        cvss.getByText("No CVSS assessments.", { exact: true }),
      ),
    ).toBeVisible();
    await expect(
      sources(page)
        .getByRole("listitem")
        .first()
        .or(sources(page).getByText("No sources.", { exact: true })),
    ).toBeVisible();
  }
  const participants = part(page, "Participants");
  await expect(
    participants
      .getByRole("toolbar", { name: "Participants" })
      .or(participants.getByText("No participants.", { exact: true })),
  ).toBeVisible();
  // The anchors of these tests lead below the top of the page, where the
  // window shows the target once every part shows its data.
  const hash = new URL(page.url()).hash.slice(1);
  if (hash !== "") {
    await expect
      .poll(() => page.evaluate(targetPlacement, hash), {
        message: `the page shows the target of #${hash} below the compact heading, or as far as it scrolls`,
      })
      .toBe("shown");
  }
}

// Where the target of an anchor lies: "shown" right below the compact
// heading, as the window scrolls it below what stays at the top, whose height
// the page takes as its scroll padding. The page scrolls from its top, where
// the heading row is full; once scrolled, the row becomes the compact heading,
// which keeps the room of the full row with a margin below it
// (src/components/detail-screen.tsx), so the target then lies that margin
// below it. Also "shown" further below while the page has scrolled to its
// end, as far as the window could scroll it. Otherwise "elsewhere", such as
// when the page scrolled before a part above the target showed all its data
// (docs/design-system.md, Main Content). Runs in the page.
//
// The compact heading has no role or name of its own: it is the element that
// sticks to the top of the window around the tabs of the screen, which the
// tab list finds, so this check reads the structure of the page, a trade-off
// against the rule that tests find elements as users do
// (docs/conventions.md, Tests). It fails, rather than passes, when that
// structure changes.
function targetPlacement(id: string): "shown" | "elsewhere" {
  const target = document.getElementById(id);
  if (target === null) {
    return "elsewhere";
  }
  const root = document.documentElement;
  const padding =
    Number.parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
  let compactHeading = document.querySelector('[role="tablist"]');
  while (
    compactHeading !== null &&
    getComputedStyle(compactHeading).position !== "sticky"
  ) {
    compactHeading = compactHeading.parentElement;
  }
  const margin =
    compactHeading === null
      ? 0
      : Number.parseFloat(getComputedStyle(compactHeading).marginBottom) || 0;
  const below = target.getBoundingClientRect().top - padding;
  const atEnd = window.scrollY >= root.scrollHeight - window.innerHeight - 1;
  return Math.abs(below - margin) <= 1 || (below > 0 && atEnd)
    ? "shown"
    : "elsewhere";
}

// A date and time as the screen shows it, such as 9 Oct 2026, 14:05.
const DATE_TIME = String.raw`\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}`;

// The line of a disabled source that Sentinel has not attempted, whose
// absent date reads "Not set".
function notAttempted(name: string): RegExp {
  return new RegExp(
    String.raw`^${name}\s*Not attempted\s*Disabled\s*Last attempt\s*–\s*Not set$`,
  );
}

// Whether the window scrolls its page in the horizontal direction.
function scrollsHorizontally(page: Page): Promise<boolean> {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
}

// Whether a value of a response body is a JSON object, whose members a test
// reads.
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// The identifiers of a package of a Ticket and of a track of the package, by
// the package name and the reference of the track, from the package tree of
// Get Ticket, as the signed-in user of the page.
async function trackIdsOf(
  page: Page,
  ticketId: string,
  packageName: string,
  reference: string,
): Promise<{ packageId: string; trackId: string }> {
  const response = await page.request.get(`/api/v1/tickets/${ticketId}`);
  expect(response.ok()).toBe(true);
  const body: unknown = await response.json();
  const packages =
    isObject(body) && isObject(body.data) && Array.isArray(body.data.packages)
      ? body.data.packages.filter(isObject)
      : [];
  const found = packages.find((item) => item.package_name === packageName);
  const tracks = Array.isArray(found?.tracks)
    ? found.tracks.filter(isObject)
    : [];
  const track = tracks.find((item) => item.reference === reference);
  const packageId = found?.id;
  const trackId = track?.id;
  if (typeof packageId !== "string" || typeof trackId !== "string") {
    throw new Error(
      `Get Ticket returned no track ${reference} of ${packageName} on ${ticketId}`,
    );
  }
  return { packageId, trackId };
}

// The id of a user of the dataset, which the dataset does not fix (Sentinel
// docs/features/platform/example-dataset.md, Users), from Get User by the
// username, as the signed-in user of the page.
async function userIdOf(page: Page, username: string): Promise<string> {
  const response = await page.request.get(`/api/v1/users/${username}`);
  expect(response.ok()).toBe(true);
  const body: unknown = await response.json();
  const id = isObject(body) && isObject(body.data) ? body.data.id : undefined;
  if (typeof id !== "string") {
    throw new Error(`Get User returned no id of ${username}`);
  }
  return id;
}

// The preview of a user, which the display name names
// (src/components/user-preview.tsx).
function userPreview(page: Page, name: string) {
  return page.getByRole("dialog", { name, exact: true });
}

// The roles of a user in the preview of the user, as a list named Roles.
function previewRoles(preview: Locator) {
  return preview.getByRole("list", { name: "Roles" }).getByRole("listitem");
}

// Moves the pointer away from every user of the screen, to the empty part of
// the sidebar, before it rests on a user, so that it enters the link anew,
// while the move tells React Aria that the user works with a pointer, without
// which it shows no preview on hover (src/components/user-preview.tsx).
async function pointerAway(page: Page) {
  await page.mouse.move(100, 500);
}

// The value of a field of the heading row, by its term: the definition of
// the same rank as the term, as the heading row comes first in the main
// content and each of its terms has one.
async function headingValue(page: Page, term: string) {
  const main = page.getByRole("main");
  const terms = await main.getByRole("term").allTextContents();
  const index = terms.indexOf(term);
  expect(index, `the term ${term} of the heading row`).toBeGreaterThanOrEqual(
    0,
  );
  return main.getByRole("definition").nth(index);
}

// A button of the part CVSS assessments, by its whole name, such as Add SUSE
// assessment, or Edit SUSE assessment v3.1 on the row of that assessment.
function cvssButton(page: Page, name: string) {
  return part(page, "CVSS assessments").getByRole("button", {
    name,
    exact: true,
  });
}

// The buttons of the part CVSS assessments that change the SUSE assessment:
// Add SUSE assessment, and Edit and Delete on the row of an assessment.
function suseButtons(locator: Locator) {
  return locator.getByRole("button", { name: /SUSE assessment/ });
}

// The row of an assessment, which its provider and its version name.
function assessmentRow(page: Page, provider: string, version: string) {
  return cvssTable(page).getByRole("row", {
    name: `${provider} v${version}`,
    exact: true,
  });
}

// The announcements of the announcer of the page that hold a text, such as
// that of the outcome of a change of the part CVSS assessments.
function cvssStatus(page: Page, text: string) {
  return announcement(page, text);
}

// Add SUSE assessment, or Edit of a SUSE assessment, by its title.
function suseDialog(page: Page, name = "Add SUSE assessment") {
  return page.getByRole("dialog", { name, exact: true });
}

// The field of the vector of a dialog of the SUSE assessment.
function vectorField(dialog: Locator) {
  return dialog.getByRole("textbox", { name: "Vector", exact: true });
}

// The select of Start from, named by the option that it shows and its label,
// "Start from (optional)" in Add.
function startFrom(dialog: Locator) {
  return dialog.getByRole("button", { name: /Start from(?: \(optional\))?$/ });
}

// Chooses an option of Start from, once its open options are checked
// (docs/conventions.md, End-to-End Tests).
async function chooseStart(page: Page, dialog: Locator, option: string) {
  await startFrom(dialog).click();
  const options = page.getByRole("listbox", { name: "Start from" });
  await expect(options).toBeVisible();
  await expectAccessible(page);
  await options.getByRole("option", { name: option, exact: true }).click();
  await expect(startFrom(dialog)).toHaveText(option);
}

// A metric of a dialog of the SUSE assessment, a group of radio buttons
// named after the metric, and in v4.0 after its group too where its name
// repeats, such as "Confidentiality Vulnerable system".
function metric(dialog: Locator, name: string) {
  return dialog.getByRole("radiogroup", { name, exact: true });
}

// A value of a metric, a radio button of its group.
function metricValue(dialog: Locator, name: string, value: string) {
  return metric(dialog, name).getByRole("radio", { name: value, exact: true });
}

test.describe("for an analyst", () => {
  test("shows a Ticket with its heading row, its description, its CVE, and its details", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page.goto("/tickets/SNTL-12");

    await expect(heading(page, "SNTL-12")).toBeVisible();
    await expect(page).toHaveTitle("SNTL-12 – Sentinel");
    // The aged SNTL-12 is Analyzed, with an override of its priority to P1,
    // and its submission is past due (Aged Tickets; Priorities).
    const main = page.getByRole("main");
    await expect(main.getByRole("term").first()).toHaveText("CVE");
    expect(
      (await main.getByRole("term").allTextContents()).slice(0, 5),
    ).toEqual(["CVE", "Status", "Severity", "Priority", "Deadline"]);
    const values = (await main.getByRole("definition").allTextContents()).slice(
      0,
      5,
    );
    expect(values.slice(0, 4)).toEqual([
      "CVE-2099-0012",
      "Analyzed",
      "High",
      "P1",
    ]);
    expect(values[4]).toMatch(
      /^Submission -\d+dSubmission overdue by \d+ days$/,
    );
    await expect(
      page.getByRole("tablist", { name: "Ticket" }).getByRole("tab"),
    ).toHaveText(["Overview", "References", "Affected versions", "Audit log"]);
    await expect(page.getByRole("tab", { name: "Overview" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // The CVE, known only from NVD, has a description and no title, and the
    // Ticket has no text of its own (CVEs; Tickets): the first part, named No
    // title, shows the description of the CVE, which the CVE does not repeat.
    const description =
      "Fictional vulnerability CVE-2099-0012 of the Sentinel example dataset.";
    await expect(
      part(page, "No title").getByText(description, { exact: true }),
    ).toBeVisible();
    const cve = part(page, "CVE-2099-0012");
    await expect(cve.getByText(description)).toHaveCount(0);
    await expect(
      cve.getByRole("link", { name: "SUSE CVE page (another site)" }),
    ).toHaveAttribute(
      "href",
      "https://www.suse.com/security/cve/CVE-2099-0012.html",
    );
    await expect(cve.getByText("Not listed")).toBeVisible();

    // The details, without a Coordinated Release Date.
    await expect(detailTerms(page)).toHaveText([
      "Assignee",
      "Deadlines",
      "Triage",
      "Submission",
      "UM",
      "QA, release",
      "Duplicates",
      "Created",
      "Last modified",
    ]);
    await expect(await detail(page, "Assignee")).toHaveText("Alice Smith");
    await expect(await detail(page, "Submission")).toContainText(
      /Overdue by \d+ days$/,
    );
    await expect(await detail(page, "Duplicates")).toHaveText("None");

    // In a window of 1280 px, the details stand beside the CVE.
    const cveBox = await cve.boundingBox();
    const detailsBox = await part(page, "Details").boundingBox();
    expect(detailsBox?.x).toBeGreaterThan(
      (cveBox?.x ?? 0) + (cveBox?.width ?? 0),
    );
    // The CVSS assessments and the sources, which the screen reads on their
    // own, have arrived.
    await expect(cvssTable(page)).toBeVisible();
    await expectSources(page);
    await expectScreenshot(page, "ticket.png");
  });

  test("explains the priority of the Ticket from its heading row", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-12");

    await page.getByRole("button", { name: "P1, override" }).click();

    const explanation = page.getByRole("dialog", { name: "P1, override" });
    await expect(explanation).toBeFocused();
    await expect(explanation).toContainText("Override set by");
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "P1, override" }),
    ).toBeFocused();
  });

  test("shows the preview of the assignee of the details once the pointer rests on it, which says that the roles aren't available when their read fails, and reads them again as it shows again", async ({
    page,
  }) => {
    // SNTL-12 is assigned to asmith, a vulnerability analyst (Users;
    // Tickets).
    await signIn(page, "asmith");
    const id = await userIdOf(page, "asmith");
    await page.goto("/tickets/SNTL-12");
    await expectOverviewShown(page);
    const assignee = (await detail(page, "Assignee")).getByRole("link", {
      name: "Alice Smith",
      exact: true,
    });
    await expect(assignee).toHaveAttribute("href", "/users/asmith");
    const preview = userPreview(page, "Alice Smith");
    const failure = preview.getByText("The roles aren't available.", {
      exact: true,
    });
    // Get User of the assignee, which the preview sends as it shows, fails.
    const entry = (url: URL) => url.pathname === `/api/v1/users/${id}`;
    await page.route(entry, (route) =>
      route.fulfill({
        status: 500,
        json: { code: "INTERNAL_ERROR", detail: "Internal server error" },
      }),
    );
    await pointerAway(page);

    await assignee.hover();

    await expect(preview.getByText("@asmith", { exact: true })).toBeVisible();
    // Once the read has been sent again twice, 1 s and then 2 s later, its
    // failure shows in place of the roles, which nothing announces
    // (docs/behaviors.md, Retries and Unconfirmed Changes; Representation of
    // a User, Preview of a user).
    await expect(failure).toBeVisible({ timeout: 10_000 });
    await expect(preview.getByText("Vulnerability analyst")).toHaveCount(0);
    await expect(preview.getByRole("status")).toHaveCount(0);
    await expect(announcement(page, "The roles aren't available.")).toHaveCount(
      0,
    );
    await expectAccessible(page);
    // Escape closes it, while the pointer stays on the assignee.
    await page.keyboard.press("Escape");
    await expect(preview).toHaveCount(0);

    // The next showing, once the pointer comes back, sends the read again.
    await page.unroute(entry);
    await pointerAway(page);
    await assignee.hover();

    await expect(previewRoles(preview)).toHaveText(["Vulnerability analyst"]);
    await expect(failure).toHaveCount(0);
  });

  test("shows a confidential Ticket with its own title and description, which the title of the page leaves out, and its Coordinated Release Date", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page.goto("/tickets/SNTL-18");

    await expect(heading(page, "SNTL-18")).toBeVisible();
    await expect(
      page.getByRole("main").getByText("Confidential", { exact: true }),
    ).toBeVisible();
    // asmith created it with a title and a description, which take the place
    // of the description that NVD gave its CVE, without a title (Tickets;
    // CVEs). The title of the page names the Ticket by its identifier alone,
    // so that the title of a confidential Ticket stays out of the history of
    // the browser.
    const title = "Fictional authentication bypass in fictional-openssh";
    const own = part(page, title);
    await expect(
      own.getByRole("heading", { level: 2, name: title, exact: true }),
    ).toBeVisible();
    await expect(
      own.getByText(
        "Reported privately by a fictional researcher; coordinated on a fictional distribution list.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Fictional vulnerability CVE-2099-0018 of the Sentinel example dataset.",
      ),
    ).toHaveCount(0);
    await expect(page.getByText(title)).toHaveCount(1);
    await expect(page).toHaveTitle("SNTL-18 – Sentinel");
    // A running embargo (Embargoes), whose CVE has an EPSS score (CVEs).
    await expect(await detail(page, "Coordinated Release Date")).toHaveText(
      /^\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}$/,
    );
    await expect(await valueOf(page, "CVE-2099-0018", "CWE")).toHaveText(
      "CWE-287",
    );
    await expect(await valueOf(page, "CVE-2099-0018", "Score")).toHaveText(
      "0.31",
    );
    await expectOverviewShown(page);
    await expectScreenshot(page, "ticket-confidential.png");
  });

  test("shows the participants of a confidential Ticket, each a link to the user's page that shows the preview of the user as the arrow keys reach it, and its access grants with Grant access and Revoke access, whose user shows the preview of the user over the dialog", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    // SNTL-18, assigned to asmith, who created it, added its package, and
    // granted access to cwhite, then to the bot account security-scanner,
    // and revoked it; dbrown maintains fictional-openssh (Tickets; Packages,
    // Tracks, and Maintainers).
    await page.goto("/tickets/SNTL-18");

    // Each participant is a link to the user's page, named in the compact
    // form.
    const participants = part(page, "Participants");
    const group = participants.getByRole("toolbar", { name: "Participants" });
    const links = group.getByRole("link");
    await expect(links).toHaveCount(3);
    expect(
      await links.evaluateAll((elements) =>
        elements.map((link) => [
          link.getAttribute("aria-label"),
          link.getAttribute("href"),
        ]),
      ),
    ).toEqual([
      ["Alice Smith", "/users/asmith"],
      ["Carol White", "/users/cwhite"],
      ["Dave Brown", "/users/dbrown"],
    ]);
    await expectOverviewShown(page);
    await participants.scrollIntoViewIfNeeded();
    await expectScreenshot(page, "ticket-participants.png");

    // The arrow keys move from user to user, and the user who takes the
    // keyboard focus shows the preview of the user after the delay, which
    // leaves the focus on the user; Escape closes it.
    const carol = group.getByRole("link", { name: "Carol White", exact: true });
    const participant = userPreview(page, "Carol White");
    await links.first().focus();

    await page.keyboard.press("ArrowRight");

    await expect(carol).toBeFocused();
    await expect(previewRoles(participant)).toHaveText(["Restricted analyst"]);
    await expect(carol).toBeFocused();
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(participant).toHaveCount(0);
    await expect(carol).toBeFocused();

    await participants.getByRole("button", { name: "Access grants" }).click();

    const dialog = page.getByRole("dialog", { name: "Access grants" });
    const grants = dialog.getByRole("list", { name: "Access grants" });
    await expect(grants.getByRole("listitem")).toHaveCount(1);
    await expect(grants.getByRole("listitem")).toHaveText(
      new RegExp(
        String.raw`^Carol White @cwhite\s*Granted by Alice Smith on ${DATE_TIME}\s*Revoke access$`,
      ),
    );
    await expect(
      grants.getByRole("button", {
        name: "Revoke access of Carol White @cwhite",
      }),
    ).toBeVisible();
    const field = dialog.getByRole("combobox", { name: "User" });
    await expect(field).toBeFocused();
    await expectScreenshot(page, "ticket-access-grants.png");
    await expectAccessible(page);

    // The user of a grant is a link to the user's page, whose preview shows
    // over the dialog once the pointer rests on it, while who granted it
    // shows in the name form, which neither links nor shows a preview. The
    // preview takes its place below the user as it shows, so it shows while
    // the date of the grant has its fixed width.
    await expect(grants.getByRole("link", { name: /Alice Smith/ })).toHaveCount(
      0,
    );
    const grantee = grants.getByRole("link", {
      name: "Carol White @cwhite",
      exact: true,
    });
    await expect(grantee).toHaveAttribute("href", "/users/cwhite");
    const user = userPreview(page, "Carol White");
    await pointerAway(page);
    await withFixedDates(page, async () => {
      await grantee.hover();
      await expect(previewRoles(user)).toHaveText(["Restricted analyst"]);
      await expectScreenshot(page, "ticket-access-grants-user-preview.png");
    });
    await expect(user.getByText("@cwhite", { exact: true })).toBeVisible();
    // The field keeps the focus.
    await expect(field).toBeFocused();
    await expectAccessible(page);

    // Escape closes the preview alone, which the field, which keeps the
    // focus, does not receive, and the dialog stays.
    await page.keyboard.press("Escape");
    await expect(user).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(field).toBeFocused();

    // Grant access without a user, which sends nothing: the error is
    // announced, and the focus stays on Grant access (docs/behaviors.md,
    // Accessibility, Announcements).
    const grantAccess = dialog.getByRole("button", { name: "Grant access" });
    await grantAccess.click();
    await expect(dialog.getByText("Choose a user.")).toBeVisible();
    await expect(announcement(page, "User: Choose a user.")).toBeAttached();
    await expect(grantAccess).toBeFocused();
    await expectScreenshot(page, "ticket-access-grants-no-user.png");
    await expectAccessible(page);

    // The active users of the directory that match, a grantee as granted.
    await field.fill("white");
    const granted = page.getByRole("option", {
      name: "Carol White Granted @cwhite",
    });
    await expect(granted).toHaveAttribute("aria-disabled", "true");
    await expectScreenshot(page, "ticket-access-grants-users.png");
    await expectAccessible(page);

    // Close with a user chosen and not granted asks before discarding it,
    // and Keep editing keeps it. ghill, without a role, has no grant.
    await field.fill("hill");
    await page.getByRole("option", { name: "Grace Hill @ghill" }).click();
    await expect(field).toHaveValue("Grace Hill @ghill");
    await dialog.getByRole("button", { name: "Close" }).click();
    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(
      discard.getByRole("button", { name: "Keep editing" }),
    ).toBeFocused();
    await expectScreenshot(page, "ticket-access-grants-discard.png");
    await expectAccessible(page);
    await discard.getByRole("button", { name: "Keep editing" }).click();
    await expect(discard).toHaveCount(0);
    await expect(field).toHaveValue("Grace Hill @ghill");

    // The confirmation of Revoke access, which Cancel leaves without a
    // change. The field closes its menu as the focus leaves it.
    await field.press("Tab");
    await expect(granted).toHaveCount(0);
    await grants
      .getByRole("button", { name: "Revoke access of Carol White @cwhite" })
      .click();
    const confirmation = page.getByRole("dialog", {
      name: "Revoke access of Carol White?",
    });
    await expect(
      confirmation.getByRole("button", { name: "Cancel" }),
    ).toBeFocused();
    await expectScreenshot(page, "ticket-access-grants-revoke.png");
    await expectAccessible(page);
    await confirmation.getByRole("button", { name: "Cancel" }).click();
    await expect(confirmation).toHaveCount(0);
    await expect(grants.getByRole("listitem")).toHaveCount(1);
  });

  test("shows the preview of a participant that takes the keyboard focus, after the delay, an inactive user with the label Inactive", async ({
    page,
  }) => {
    // The inactive eblack ignored SNTL-17 and remains its assignee, its one
    // participant (Users; Tickets).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-17");
    await expectOverviewShown(page);
    const group = part(page, "Participants").getByRole("toolbar", {
      name: "Participants",
    });
    const participant = group.getByRole("link", {
      name: "Eve Black (inactive)",
      exact: true,
    });
    await expect(group.getByRole("link")).toHaveCount(1);
    await expect(participant).toHaveAttribute("href", "/users/eblack");
    const preview = userPreview(page, "Eve Black");
    // The group is one stop of the Tab key, which the participant takes from
    // the element before it.
    await participant.focus();
    await page.keyboard.press("Shift+Tab");
    await expect(participant).not.toBeFocused();

    await page.keyboard.press("Tab");

    await expect(participant).toBeFocused();
    await expect(preview.getByText("@eblack", { exact: true })).toBeVisible();
    await expect(preview.getByText("Inactive", { exact: true })).toBeVisible();
    await expect(previewRoles(preview)).toHaveText(["Vulnerability analyst"]);
    await expect(participant).toBeFocused();
    await expectAccessible(page);
    // Escape closes it, and the focus stays on the participant.
    await page.keyboard.press("Escape");
    await expect(preview).toHaveCount(0);
    await expect(participant).toBeFocused();
  });

  test("shows a Ticket without a CVE and its duplicate, each with its own text and linked to the other", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page.goto("/tickets/SNTL-21");

    await expect(heading(page, "SNTL-21")).toBeVisible();
    // The title that bwilson gave it, and the description of its creation
    // (Tickets).
    await expect(
      part(page, "Fictional heap overflow in fictional-lz4").getByText(
        "Reported on a fictional upstream issue tracker before any CVE was requested.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(part(page, "CVE").getByText("No CVE.")).toBeVisible();
    // Without a CVE, the Ticket has no CVSS assessments.
    await expect(part(page, "CVSS assessments")).toHaveCount(0);
    // SNTL-32, a duplicate of SNTL-22, was repointed to SNTL-21 when SNTL-22
    // became its duplicate (Tickets).
    const duplicates = (await detail(page, "Duplicates")).getByRole("link");
    await expect(duplicates).toHaveText(["SNTL-22", "SNTL-32"]);
    const duplicate = duplicates.filter({ hasText: "SNTL-22" });
    await expectOverviewShown(page);
    await expectScreenshot(page, "ticket-without-cve.png");

    await duplicate.click();

    await expect(heading(page, "SNTL-22")).toBeFocused();
    await expect(page).toHaveURL("/tickets/SNTL-22");
    // A duplicate has no due dates (Sentinel
    // docs/features/tickets/ticket-deadlines.md, Null Due Dates).
    await expect(await detail(page, "Deadlines")).toHaveText("–Not set");
    // Without a severity or a priority (Tickets; Priorities).
    await expect(page.getByText("Severity not set")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Not yet prioritizable" }),
    ).toBeVisible();
    // A description of its own, which bwilson gave it, without a title
    // (Tickets).
    await expect(
      part(page, "No title").getByText(
        "Reported a second time by a fictional partner; tracked in SNTL-21.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(page).toHaveTitle("SNTL-22 – Sentinel");
    await expectAccessible(page);
    await (
      await detail(page, "Original")
    )
      .getByRole("link", { name: "SNTL-21" })
      .click();
    await expect(heading(page, "SNTL-21")).toBeFocused();
  });

  test("shows the exploitation and the external identifiers of a CVE", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page.goto("/tickets/SNTL-10");

    const cve = part(page, "CVE-2099-0010");
    // The GHSA ingestion of the dataset supplies the identifier without the
    // address of its advisory (CVEs), so it shows as text, without a link.
    await expect(cve.getByText("GHSA-2c4f-7h9j-mqrv")).toBeVisible();
    await expect(cve.getByRole("link", { name: /GHSA/ })).toHaveCount(0);
    await expect(
      await valueOf(page, "CVE-2099-0010", "Exploitation"),
    ).toHaveText("PoC");
    await expect(await valueOf(page, "CVE-2099-0010", "Percentile")).toHaveText(
      "0.96",
    );
    await expectAccessible(page);

    await page.goto("/tickets/SNTL-8");

    // A CVE rejected at the load of the dataset, less two days (CVEs).
    await expect(part(page, "CVE-2099-0008 Rejected")).toBeVisible();
    await expect(
      await valueOf(page, "CVE-2099-0008 Rejected", "Rejected"),
    ).toHaveText(/^\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}$/);
  });

  test("shows the CNA of a CVE, whose name opens its details", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    // The CVE of SNTL-6 belongs to fictional-plugins, under the auto-ignore
    // policy, with two types and a scope of two lines (CNAs).
    await page.goto("/tickets/SNTL-6");

    const cve = part(page, "CVE-2099-0006");
    const name = cve.getByRole("button", {
      name: "Fictional Plugin Foundation",
      exact: true,
    });
    const popover = page.getByRole("dialog", {
      name: "Fictional Plugin Foundation",
    });
    // The popover takes its place below the name as it opens, so the
    // reference opens it while the dates before the name have their fixed
    // widths, once the other reads of the screen have arrived.
    await expectSources(page);
    await expect(
      part(page, "CVSS assessments").getByText("No CVSS assessments."),
    ).toBeVisible();
    await expect(await detail(page, "Duplicates")).toHaveText("None");
    await withFixedDates(page, async () => {
      await name.click();
      await expect(
        popover.getByText("fictional-plugins", { exact: true }),
      ).toBeVisible();
      await expectScreenshot(page, "ticket-cna.png");
    });
    await page.keyboard.press("Escape");
    await expect(name).toBeFocused();

    await name.click();
    await expect(popover).toBeFocused();
    await expect(
      popover.getByText("fictional-plugins", { exact: true }),
    ).toBeVisible();
    await expect(popover.getByRole("term")).toHaveText([
      "Types",
      "Auto-ignore",
      "Scope",
    ]);
    await expect(popover.getByRole("listitem")).toHaveText([
      "Open Source",
      "Researcher",
    ]);
    const values = popover.getByRole("definition");
    await expect(values.nth(1)).toHaveText(
      "Yes, new Tickets are ignored automatically",
    );
    // The scope keeps its two lines, and its address stays text.
    expect(await values.nth(2).innerText()).toBe(
      "Plugins of the fictional plugin directory.\nPlugin list: https://plugins.example.com",
    );
    await expect(popover.getByRole("link")).toHaveCount(0);
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(name).toBeFocused();

    // The CVE of SNTL-10 belongs to Example Corporation, which is not under
    // the policy.
    await page.goto("/tickets/SNTL-10");
    await part(page, "CVE-2099-0010")
      .getByRole("button", { name: "Example Corporation", exact: true })
      .click();
    const example = page.getByRole("dialog", { name: "Example Corporation" });
    await expect(example.getByRole("definition").nth(1)).toHaveText("No");
    await expectAccessible(page);

    // The CVE of SNTL-13 belongs to a CNA without a name.
    await page.goto("/tickets/SNTL-13");
    await expect(part(page, "CVE-2099-0013")).toBeVisible();
    await expect(await valueOf(page, "CVE-2099-0013", "CNA")).toHaveText(
      "Unnamed CNA",
    );
    await expect(
      part(page, "CVE-2099-0013").getByRole("button", { name: /CNA/ }),
    ).toHaveCount(0);
    await expectAccessible(page);

    // The CVE of SNTL-12 has no CNA.
    await page.goto("/tickets/SNTL-12");
    await expect(part(page, "CVE-2099-0012")).toBeVisible();
    await expect(await valueOf(page, "CVE-2099-0012", "CNA")).toHaveText(
      "–Not set",
    );
  });

  test("reflows at 320 CSS pixels, in one column, the details first", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-12");
    await expect(heading(page, "SNTL-12")).toBeVisible();
    await expect(cvssTable(page)).toBeVisible();

    // Above the first part of the main column, the title and the
    // description, named No title for SNTL-12 (CVEs; Tickets).
    const detailsBox = await part(page, "Details").boundingBox();
    const firstBox = await part(page, "No title").boundingBox();
    expect((detailsBox?.y ?? 0) + (detailsBox?.height ?? 0)).toBeLessThan(
      firstBox?.y ?? 0,
    );
    expect(await scrollsHorizontally(page)).toBe(false);
  });

  test("shows the package tree of a Ticket, its maintainers, each showing the preview of the user, phases, and Products", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page.goto("/tickets/SNTL-12#packages");

    // SNTL-12 has two packages with different maintainers, and a package with
    // two maintainers (Packages, Tracks, and Maintainers).
    const packages = part(page, "Packages");
    await expect(packages.getByRole("heading", { level: 3 })).toHaveText([
      "fictional-openssl",
      "fictional-zlib",
    ]);
    await expect(
      packages.getByRole("button", {
        name: "2 maintainers of fictional-openssl",
      }),
    ).toBeVisible();
    await expect(
      packages.getByRole("button", { name: "1 maintainer of fictional-zlib" }),
    ).toBeVisible();
    // Its IBS track, Affected, its submission past due (Aged Tickets).
    const openssl = packages
      .getByRole("listitem")
      .filter({
        has: page.getByText("SUSE:FLES-15-SP7:Update", { exact: true }),
      })
      .last();
    await expect(openssl.getByText("Affected", { exact: true })).toBeVisible();
    // Its pipeline, whose Phases ends with its delivery, Pending.
    const pipeline = openssl.getByRole("button", {
      name: /^Phases of fictional-openssl, SUSE:FLES-15-SP7:Update: Triage done; Submission overdue by \d+ days?, current; UM (?:due|overdue) .+; QA due in \d+ days?; delivery pending$/,
    });
    await expect(pipeline).toBeVisible();
    await expect(openssl.getByText("Delivery")).toHaveCount(0);
    await expect(
      openssl.getByText("Fictional Linux Enterprise Server 15 SP7"),
    ).toBeVisible();
    // An Affected track: its Products show their release in their details
    // only.
    await expect(openssl.getByText(/release/i)).toHaveCount(0);
    // Its Git track, Affected, whose open package pull request completes its
    // submission, with its UM due in a day (Aged Tickets; Git Pull
    // Requests): its pipeline, whose Phases ends with its delivery, In
    // progress.
    const zlib = packages
      .getByRole("listitem")
      .filter({ has: page.getByText("SUSE:FLFO:16.0", { exact: true }) })
      .last();
    const gitPipeline = zlib.getByRole("button", {
      name: /^Phases of fictional-zlib, SUSE:FLFO:16\.0: Triage done; Submission done; UM due in [^;]+, current; QA due in \d+ days?; delivery in progress$/,
    });
    await expect(gitPipeline).toBeVisible();
    await expect(zlib.getByText("Delivery")).toHaveCount(0);
    await expect(zlib.getByText(/release/i)).toHaveCount(0);
    // No track shows a deadline badge, which the pipeline replaces.
    await expect(
      packages.getByText(/^(?:Triage|Submission|UM|QA|Release) -?\d+d$/),
    ).toHaveCount(0);
    // No hidden record.
    await expect(
      page.getByRole("switch", { name: "Show hidden 0" }),
    ).toBeDisabled();
    // Once every read of the tab has arrived, the page shows the target of
    // its anchor, which moves the pipeline: the click waits for it, so that
    // Phases does not open where the pipeline was (docs/conventions.md,
    // End-to-End Tests).
    await expectOverviewShown(page);
    // Phases reads the requests of the track as it opens.
    const requests = Promise.all(
      ["submission-requests", "release-requests"].map((list) =>
        page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname ===
            `/api/v1/tickets/SNTL-12/${list}`,
        ),
      ),
    );

    await pipeline.click();

    const phases = page.getByRole("dialog", { name: "Phases" });
    await expect(phases).toBeFocused();
    await expect(phases).toContainText("Submission · Maintainer");
    await expect(phases).toContainText(/DeliveryPending$/);
    // The track has no IBS request (IBS Requests), so no phase shows one.
    for (const response of await requests) {
      expect(response.ok()).toBe(true);
    }
    await expect(phases.getByRole("link")).toHaveCount(0);
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(pipeline).toBeFocused();
    // Phases of the Git track reads its package pull requests and its
    // codestream pull requests as it opens.
    const pullRequests = Promise.all(
      ["package", "codestream"].map((type) =>
        page.waitForResponse((response) => {
          const url = new URL(response.url());
          return (
            url.pathname === "/api/v1/tickets/SNTL-12/pull-requests" &&
            url.searchParams.get("pull_request_type") === type
          );
        }),
      ),
    );

    await gitPipeline.click();

    // Its open package pull request 21, at the end of the line of
    // Submission, and no codestream pull request (Git Pull Requests).
    const gitPhases = page.getByRole("dialog", { name: "Phases" });
    await expect(gitPhases).toBeFocused();
    for (const response of await pullRequests) {
      expect(response.ok()).toBe(true);
    }
    const packageRequest = gitPhases
      .getByRole("listitem")
      .filter({ hasText: "Submission · Maintainer" })
      .getByRole("link");
    await expect(packageRequest).toHaveAccessibleName(
      "fictional-pool/fictional-zlib!21, Open (another site)",
    );
    await expect(packageRequest).toHaveAttribute(
      "href",
      "https://src.suse.de/fictional-pool/fictional-zlib/pulls/21",
    );
    await expect(gitPhases.getByRole("link")).toHaveCount(1);
    await expect(gitPhases).toContainText(/DeliveryIn progress$/);
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(gitPipeline).toBeFocused();

    const maintainers = page.getByRole("dialog", {
      name: "Maintainers of fictional-openssl",
    });
    // A maintainer is a link to the user's page, whose preview shows over the
    // popover of the maintainers once the pointer rests on it: ghill holds no
    // role (Users). The popover and the preview take their places below their
    // button and their link as they show, so they show while the dates of the
    // page have their fixed widths.
    const maintainer = maintainers.getByRole("link", {
      name: "Grace Hill @ghill",
      exact: true,
    });
    const user = userPreview(page, "Grace Hill");
    await withFixedDates(page, async () => {
      await packages
        .getByRole("button", { name: "2 maintainers of fictional-openssl" })
        .click();
      await expect(maintainers.getByRole("listitem")).toHaveText([
        "Dave Brown @dbrown",
        "Grace Hill @ghill",
      ]);
      await pointerAway(page);

      await maintainer.hover();

      await expect(user.getByText("No roles", { exact: true })).toBeVisible();
      await expectScreenshot(page, "ticket-maintainers-user-preview.png");
    });
    await expect(maintainer).toHaveAttribute("href", "/users/ghill");
    await expect(user.getByText("@ghill", { exact: true })).toBeVisible();
    // The popover of the maintainers keeps the focus.
    await expect(maintainers).toBeFocused();
    await expectAccessible(page);
    // Escape closes the preview alone, and the popover of the maintainers
    // stays with the focus; a second Escape closes it.
    await page.keyboard.press("Escape");
    await expect(user).toHaveCount(0);
    await expect(maintainers).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(maintainers).toHaveCount(0);

    await packages
      .getByRole("button", { name: "Fictional Linux Enterprise Micro 6.2" })
      .click();

    const product = page.getByRole("dialog", {
      name: "Fictional Linux Enterprise Micro 6.2",
    });
    await expect(product).toBeFocused();
    await expect(
      product.getByText("cpe:/o:example:fles-micro:6.2"),
    ).toBeVisible();
    // Micro 6.2 has no lifecycle data (Product Catalog).
    // Its eligibility is automatic: neither user-pen nor who set it. Sentinel
    // observes the QA of the Git track, which its release completes.
    await expect(product.getByRole("definition")).toHaveText([
      "Eligible",
      "Not available",
      "Not released",
    ]);
    await expectAccessible(page);
  });

  test("shows the pull requests of a Git track in Phases, the release of its Products, and a delivery in Phases", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-26#packages");

    // SNTL-26 is Analyzed and not Resolved through its IBS track
    // fictional-glibc, Affected, its delivery In progress (IBS Requests).
    // Its Fixed Git track fictional-libidn is released, with every phase
    // done: Micro 6.2 by an advisory, Server 16.0 by a shipped build of the
    // same advisory, without a time; and its Fixed Git track
    // fictional-libunistring, without a pull request, with every phase done
    // and its delivery Pending, which is not relevant on a Fixed track, so
    // no Delivery Pending (Sentinel docs/features/packages/package-model.md,
    // Delivery Relevance Indicator): Server 16.0 by the changelogs of the
    // builds that its repository ships, without a time (Tickets; Packages,
    // Tracks, and Maintainers; Git Pull Requests).
    const packages = part(page, "Packages");
    const trackOf = (name: string) =>
      packages
        .getByRole("listitem")
        .filter({
          has: page.getByRole("button", {
            name: new RegExp(`^Phases of ${name}, SUSE:FLFO:16\\.0: `),
          }),
        })
        .last();
    const libidn = trackOf("fictional-libidn");
    await expect(libidn.getByText("Fixed", { exact: true })).toBeVisible();
    await expect(libidn.getByText(/release/i)).toHaveCount(0);
    const gitPipeline = libidn.getByRole("button", {
      name: "Phases of fictional-libidn, SUSE:FLFO:16.0: Triage done; Submission done; UM done; QA done; delivery released",
      exact: true,
    });
    await expect(gitPipeline).toBeVisible();
    const libunistring = trackOf("fictional-libunistring");
    await expect(
      libunistring.getByText("Fixed", { exact: true }),
    ).toBeVisible();
    await expect(libunistring.getByText(/release/i)).toHaveCount(0);
    await expect(
      libunistring.getByRole("button", {
        name: "Phases of fictional-libunistring, SUSE:FLFO:16.0: Triage done; Submission done; UM done; QA done",
        exact: true,
      }),
    ).toBeVisible();
    const glibc = packages
      .getByRole("listitem")
      .filter({
        has: page.getByText("SUSE:FLES-15-SP7:Update", { exact: true }),
      })
      .last();
    await expect(glibc.getByText(/release/i)).toHaveCount(0);
    const pipeline = glibc.getByRole("button", {
      name: /^Phases of fictional-glibc, SUSE:FLES-15-SP7:Update: .*; delivery in progress$/,
    });
    await expect(pipeline).toBeVisible();
    // Once every read of the tab has arrived, the page shows the target of
    // its anchor, which moves the pipeline: the click waits for it.
    await expectOverviewShown(page);
    await expectAccessible(page);

    await pipeline.click();

    // Its accepted submission request 900006 and the release request 900007
    // in review (IBS Requests), at the ends of the lines of Submission and
    // QA.
    const phases = page.getByRole("dialog", { name: "Phases" });
    await expect(phases).toBeFocused();
    const submission = phases
      .getByRole("listitem")
      .filter({ hasText: "Submission · Maintainer" })
      .getByRole("link");
    const qa = phases
      .getByRole("listitem")
      .filter({ hasText: "QA · QA" })
      .getByRole("link");
    await expect(submission).toHaveAttribute(
      "href",
      "https://build.suse.de/request/show/900006",
    );
    await expect(qa).toHaveAttribute(
      "href",
      "https://build.suse.de/request/show/900007",
    );
    await expect(phases.getByRole("button", { name: /more/ })).toHaveCount(0);
    await expect(submission).toHaveAccessibleName(
      "SR 900006, Accepted (another site)",
    );
    await expect(qa).toHaveAccessibleName("RR 900007, Review (another site)");
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(pipeline).toBeFocused();

    await gitPipeline.click();

    // Its merged package pull request 22 at the end of the line of
    // Submission, and at the end of the line of UM its merged codestream
    // pull request 902, which replaced 901, closed (Git Pull Requests).
    const gitPhases = page.getByRole("dialog", { name: "Phases" });
    await expect(gitPhases).toBeFocused();
    const packageRequest = gitPhases
      .getByRole("listitem")
      .filter({ hasText: "Submission · Maintainer" })
      .getByRole("link");
    const um = gitPhases
      .getByRole("listitem")
      .filter({ hasText: "UM · Maintenance update team" });
    const codestreamRequest = um.getByRole("link");
    await expect(packageRequest).toHaveAccessibleName(
      "fictional-pool/fictional-libidn!22, Merged (another site)",
    );
    await expect(packageRequest).toHaveAttribute(
      "href",
      "https://src.suse.de/fictional-pool/fictional-libidn/pulls/22",
    );
    await expect(codestreamRequest).toHaveAccessibleName(
      "fictional-products/FLFO!902, Merged (another site)",
    );
    await expect(codestreamRequest).toHaveAttribute(
      "href",
      "https://src.suse.de/fictional-products/FLFO/pulls/902",
    );
    await expect(
      um.getByRole("button", {
        name: "1 more codestream pull request: fictional-products/FLFO!901, Closed",
        exact: true,
      }),
    ).toHaveText("+1");
    await expect(gitPhases.getByRole("link")).toHaveCount(2);
    await expect(gitPhases).toContainText(/DeliveryReleased$/);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-pull-requests.png");
    await page.keyboard.press("Escape");
    await expect(gitPipeline).toBeFocused();

    // Server 16.0 is released without a date below both tracks, Micro 6.2
    // with the date of its advisory.
    for (const [track, name, release] of [
      [libidn, "Fictional Linux Enterprise Server 16.0", /^Released$/],
      [
        libidn,
        "Fictional Linux Enterprise Micro 6.2",
        /^Released \d{1,2} \w{3} \d{4}, \d{2}:\d{2}$/,
      ],
      [libunistring, "Fictional Linux Enterprise Server 16.0", /^Released$/],
    ] as const) {
      await track.getByRole("button", { name, exact: true }).click();

      const product = page.getByRole("dialog", { name });
      await expect(product).toBeFocused();
      await expect(product.getByRole("definition").last()).toHaveText(release);
      await expectAccessible(page);
      await page.keyboard.press("Escape");
      await expect(product).toHaveCount(0);
    }
  });

  test("shows the phases that Sentinel does not observe on a Ticket without a CVE", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-30#packages");

    // SNTL-30, without a CVE, is Analyzed through the Affected track of
    // fictional-libarchive, whose later phases Sentinel does not observe
    // (Tickets; Packages, Tracks, and Maintainers): its pipeline shows them
    // as not observed, without Delivery Pending, and its Product, which does
    // not keep the Ticket from Resolved, shows no release on its line.
    const packages = part(page, "Packages");
    const libarchive = packages
      .getByRole("listitem")
      .filter({
        has: page.getByText("SUSE:FLES-15-SP7:Update", { exact: true }),
      })
      .last();
    await expect(
      libarchive.getByRole("button", {
        name: "Phases of fictional-libarchive, SUSE:FLES-15-SP7:Update: Triage done; Submission not observed; UM not observed; QA not observed",
        exact: true,
      }),
    ).toBeVisible();
    await expect(libarchive.getByText("Delivery")).toHaveCount(0);
    await expect(libarchive.getByText(/release/i)).toHaveCount(0);
    await expectOverviewShown(page);

    await libarchive
      .getByRole("button", {
        name: "Fictional Linux Enterprise Server 15 SP7",
        exact: true,
      })
      .click();

    const product = page.getByRole("dialog", {
      name: "Fictional Linux Enterprise Server 15 SP7",
    });
    await expect(product).toBeFocused();
    await expect(product.getByRole("definition").last()).toHaveText(
      "Not observed",
    );
  });

  test("shows the release of each Product in its details, with its date where its evidence has a time", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-14#packages");

    // SNTL-14 is Resolved: of its package fictional-libxml, Server 15 SP7 is
    // released by an advisory, Server LTSS 15 SP5 by the track release of RR
    // 900003, both with a time, Server 17.0 by its own GA, which ships the
    // build of RR 900003, and Micro 6.2 by the GA project of its codestream,
    // both without one (Tickets; Sentinel
    // docs/features/packages/ibs-product-release-detection.md, Release
    // Evidence).
    const packages = part(page, "Packages");
    const releases = [
      ["Fictional Linux Enterprise Server 15 SP7", /^Released \d/],
      ["Fictional Linux Enterprise Server LTSS 15 SP5", /^Released \d/],
      ["Fictional Linux Enterprise Server 17.0", /^Released$/],
      ["Fictional Linux Enterprise Micro 6.2", /^Released$/],
    ] as const;
    for (const [name] of releases) {
      // No Product keeps the Ticket from Resolved, so none shows its release
      // on its line.
      const line = packages
        .getByRole("listitem")
        .filter({ has: page.getByRole("button", { name, exact: true }) })
        .last();
      await expect(line.getByRole("button", { name })).toBeVisible();
      await expect(line.getByText(/release/i)).toHaveCount(0);
    }
    await expectOverviewShown(page);

    for (const [name, release] of releases) {
      await packages.getByRole("button", { name, exact: true }).click();
      const product = page.getByRole("dialog", { name });
      await expect(product).toBeFocused();
      const terms = await product.getByRole("term").allTextContents();
      expect(terms).toContain("Release");
      await expect(
        product.getByRole("definition").nth(terms.indexOf("Release")),
      ).toHaveText(release);
      if (name === "Fictional Linux Enterprise Micro 6.2") {
        await expectScreenshot(page, "ticket-product-released.png");
      }
      await expectAccessible(page);
      await page.keyboard.press("Escape");
      await expect(product).toHaveCount(0);
    }
  });

  test("shows the IBS requests of a track in Phases, the state of each in the tooltip of its link", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-13#packages");

    // The IBS track of fictional-httpd of SNTL-13 is Affected, its delivery
    // In progress, with the submission request 900001 in review, created
    // after 900000, which IBS declined, and no release request (Aged
    // Tickets; IBS Requests).
    const packages = part(page, "Packages");
    const httpd = packages
      .getByRole("listitem")
      .filter({
        has: page.getByText("SUSE:FLES-15-SP7:Update", { exact: true }),
      })
      .last();
    const pipeline = httpd.getByRole("button", {
      name: /^Phases of fictional-httpd, SUSE:FLES-15-SP7:Update: .*; delivery in progress$/,
    });
    await expect(pipeline).toBeVisible();
    // Once every read of the tab has arrived, the page shows the target of
    // its anchor, which moves the pipeline: the click waits for it.
    await expectOverviewShown(page);
    // Phases reads the requests of the track as it opens.
    const requests = Promise.all(
      ["submission-requests", "release-requests"].map((list) =>
        page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname ===
            `/api/v1/tickets/SNTL-13/${list}`,
        ),
      ),
    );

    await pipeline.click();

    const phases = page.getByRole("dialog", { name: "Phases" });
    await expect(phases).toBeFocused();
    const submission = phases
      .getByRole("listitem")
      .filter({ hasText: "Submission · Maintainer" });
    const request = submission.getByRole("link", { name: /^SR 900001\b/ });
    await expect(request).toHaveAttribute(
      "href",
      "https://build.suse.de/request/show/900001",
    );
    await expect(
      submission.getByRole("button", {
        name: "1 more submission request: SR 900000, Declined",
        exact: true,
      }),
    ).toHaveText("+1");
    // Neither a release request at QA nor another request, once both reads
    // have answered.
    for (const response of await requests) {
      expect(response.ok()).toBe(true);
    }
    await expect(
      phases
        .getByRole("listitem")
        .filter({ hasText: "QA · QA" })
        .getByRole("link"),
    ).toHaveCount(0);
    await expect(phases.getByRole("link")).toHaveCount(1);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-phases.png");

    await page.keyboard.press("Tab");

    await expect(request).toBeFocused();
    await expect(page.getByRole("tooltip")).toHaveText("Review");
    await expectAccessible(page);
    await expect(request).toHaveAccessibleName(
      "SR 900001, Review (another site)",
    );

    // Escape first hides the tooltip, then closes Phases
    // (docs/design-system.md, Track Milestones).
    await page.keyboard.press("Escape");

    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(phases).toBeVisible();
    await expect(request).toBeFocused();

    await page.keyboard.press("Escape");

    await expect(phases).toHaveCount(0);
    await expect(pipeline).toBeFocused();
  });

  test(
    "opens the IBS requests of a track without a pipeline from the delivery on its line",
    { tag: "@changes-data" },
    async ({ page }) => {
      // The IBS track of fictional-httpd of SNTL-13, Affected, its delivery
      // In progress (Packages, Tracks, and Maintainers; IBS Requests),
      // becomes Not affected: without work, it shows no pipeline, while its
      // delivery, which the affectedness does not reset, stays relevant and
      // shows on its line (Sentinel docs/features/packages/package-model.md,
      // Affectedness-Delivery Independence; Delivery Relevance Indicator).
      // No other test of this project relies on SNTL-13: every other test
      // that does, in this module or in ticket-list.spec.ts, is read-only, in
      // the project that runs first.
      await signIn(page, "asmith");
      const { packageId, trackId } = await trackIdsOf(
        page,
        "SNTL-13",
        "fictional-httpd",
        "SUSE:FLES-15-SP7:Update",
      );
      // Change Track Status, sent as the UI sends a change: by the page, from
      // the UI's origin, with the session cookie, which the cross-origin
      // request protection accepts (Sentinel
      // docs/features/identity/authentication.md, Cross-Origin Request
      // Protection).
      const status = await page.evaluate(async (path) => {
        const response = await fetch(path, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "not_affected" }),
        });
        return response.status;
      }, `/api/v1/tickets/SNTL-13/packages/${packageId}/tracks/${trackId}`);
      expect(status).toBe(200);

      await page.goto("/tickets/SNTL-13#packages");

      const httpd = part(page, "Packages")
        .getByRole("listitem")
        .filter({
          has: page.getByText("SUSE:FLES-15-SP7:Update", { exact: true }),
        })
        .last();
      const delivery = httpd.getByRole("button", {
        name: "Delivery of fictional-httpd, SUSE:FLES-15-SP7:Update: In progress",
        exact: true,
      });
      await expect(delivery).toHaveText("In progress");
      await expect(httpd.getByText("Delivery", { exact: true })).toBeVisible();
      await expect(
        httpd.getByText("Not affected", { exact: true }),
      ).toBeVisible();
      await expect(
        httpd.getByRole("button", { name: /^Phases of/ }),
      ).toHaveCount(0);
      // Once every read of the tab has arrived, the page shows the target of
      // its anchor, which moves the delivery: the click waits for it.
      await expectOverviewShown(page);
      // The popover reads the requests of the track as it opens.
      const requests = Promise.all(
        ["submission-requests", "release-requests"].map((list) =>
          page.waitForResponse(
            (response) =>
              new URL(response.url()).pathname ===
              `/api/v1/tickets/SNTL-13/${list}`,
          ),
        ),
      );

      await delivery.click();

      // The submission request 900001 in review, created after 900000, which
      // IBS declined, and no release request (IBS Requests).
      const popover = page.getByRole("dialog", { name: "Delivery" });
      await expect(popover).toBeFocused();
      await expect(popover.getByRole("term")).toHaveText(["Submission", "QA"]);
      const submission = popover.getByRole("definition").first();
      const request = submission.getByRole("link");
      await expect(request).toHaveAccessibleName(
        "SR 900001, Review (another site)",
      );
      await expect(request).toHaveAttribute(
        "href",
        "https://build.suse.de/request/show/900001",
      );
      await expect(
        submission.getByRole("button", {
          name: "1 more submission request: SR 900000, Declined",
          exact: true,
        }),
      ).toHaveText("+1");
      for (const response of await requests) {
        expect(response.ok()).toBe(true);
      }
      await expect(popover.getByRole("definition").last()).toHaveText("None");
      await expectAccessible(page);
      await expectScreenshot(page, "ticket-delivery.png");

      // Tab reaches the request, whose tooltip states its state; Escape
      // first hides the tooltip, then closes the popover
      // (docs/design-system.md, Menus, Popovers, and Tooltips).
      await page.keyboard.press("Tab");

      await expect(request).toBeFocused();
      await expect(page.getByRole("tooltip")).toHaveText("Review");

      await page.keyboard.press("Escape");

      await expect(page.getByRole("tooltip")).toHaveCount(0);
      await expect(popover).toBeVisible();
      await expect(request).toBeFocused();

      await page.keyboard.press("Escape");

      await expect(popover).toHaveCount(0);
      await expect(delivery).toBeFocused();
    },
  );

  test("shows the hidden records of a Ticket in gray, with their label", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-16#packages");

    // The package tree of SNTL-16 holds a direct exclusion at each level and
    // every reason for a record not to be actionable: of its three packages,
    // only fictional-kernel and its SUSE:FLES-15-SP5:Update track show, whose
    // Server 15 SP7 is excluded (Packages, Tracks, and Maintainers).
    const packages = part(page, "Packages");
    await expect(packages.getByRole("heading", { level: 3 })).toHaveText([
      "fictional-kernel",
    ]);
    await expect(packages.getByText("SUSE:FLES-15-SP5:Update")).toBeVisible();
    await expect(packages.getByText("SUSE:FLES-15-SP3:Update")).toHaveCount(0);
    await expect(packages.getByText("SUSE:FLES-15-SP4:Update")).toHaveCount(0);
    // The SP5 track is Affected without a Product that is both actionable and
    // eligible, so it has no work: no pipeline and no Delivery Pending.
    await expect(
      packages.getByText("Not eligible", { exact: true }),
    ).toBeVisible();
    await expect(packages.getByText("Delivery")).toHaveCount(0);
    await expect(
      packages.getByRole("button", { name: /^Phases of/ }),
    ).toHaveCount(0);

    // Once every read of the tab has arrived, the page shows the target of
    // its anchor, which moves Show hidden: the click waits for it, and Show
    // hidden keeps the scroll position for the screenshot.
    await expectOverviewShown(page);

    // Five hidden records whose parent shows: Server 15 SP7, the SP3 and the
    // excluded SP4 tracks of fictional-kernel, the excluded
    // fictional-kernel-firmware, and fictional-kernel-compat, whose only
    // track holds only the EOL Server 15 SP3.
    await packages.getByText("Show hidden 5").click();

    await expect(
      page.getByRole("switch", { name: "Show hidden 5" }),
    ).toBeChecked();
    await expect(page).toHaveURL("/tickets/SNTL-16?hidden=shown#packages");
    await expect(packages.getByRole("heading", { level: 3 })).toHaveText([
      "fictional-kernel",
      "fictional-kernel-compat",
      "fictional-kernel-firmware",
    ]);
    // The label Excluded on each record that its own marker excludes, and
    // EOL on each Server 15 SP3, also under a hidden parent.
    await expect(packages.getByText("Excluded", { exact: true })).toHaveCount(
      3,
    );
    await expect(packages.getByText("EOL", { exact: true })).toHaveCount(2);
    const sp5 = packages
      .getByRole("listitem")
      .filter({
        has: page.getByText("SUSE:FLES-15-SP5:Update", { exact: true }),
      })
      .last();
    await expect(
      sp5
        .getByRole("listitem")
        .filter({
          has: page.getByRole("button", {
            name: "Fictional Linux Enterprise Server 15 SP7",
          }),
        })
        .getByText("Excluded", { exact: true }),
    ).toBeVisible();
    await expectScreenshot(page, "ticket-hidden-records.png");

    await page.reload();

    await expect(
      page.getByRole("switch", { name: "Show hidden 5" }),
    ).toBeChecked();
    await expect(packages.getByText("SUSE:FLES-15-SP3:Update")).toHaveCount(2);
    await expect(packages.getByText("SUSE:FLES-15-SP4:Update")).toBeVisible();
  });

  test("shows who set the eligibility of a Product by hand, and when", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-16#packages");

    // asmith set the eligibility of Server LTSS 15 SP5 of SNTL-16 by hand,
    // to not eligible (Packages, Tracks, and Maintainers).
    const ltss = part(page, "Packages").getByRole("button", {
      name: "Fictional Linux Enterprise Server LTSS 15 SP5",
    });
    // Once every read of the tab has arrived, the page shows the target of
    // its anchor, which moves the Product: the click waits for it, so that
    // its details do not open where the Product was (docs/conventions.md,
    // End-to-End Tests).
    await expectOverviewShown(page);

    await ltss.click();

    const product = page.getByRole("dialog", {
      name: "Fictional Linux Enterprise Server LTSS 15 SP5",
    });
    await expect(product).toBeFocused();
    await expect(product.getByRole("definition")).toHaveText([
      new RegExp(
        String.raw`^Not eligible, set by handSet by Alice Smith on ${DATE_TIME}$`,
      ),
      "Extended support",
    ]);
    // asmith holds manage_packages, and SNTL-16 is Resolved (Users;
    // Tickets): the actions of the Product follow its details.
    await expect(
      product
        .getByRole("menu", { name: "Actions", exact: true })
        .getByRole("menuitem"),
    ).toHaveText([
      "Mark as eligible",
      "Return to automatic eligibility",
      "Exclude from this track",
    ]);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-product-set-by-hand.png");
    await page.keyboard.press("Escape");
    await expect(ltss).toBeFocused();
  });

  test("offers an analyst who manages packages the menu of the actions of each package and track, and the affectedness of each track as a select", async ({
    page,
  }) => {
    // asmith holds manage_packages, and SNTL-12, with a CVE, is Analyzed
    // (Users; Tickets): every affectedness but Fixed, which needs
    // admin_ticket_ops on a Ticket with a CVE (Sentinel
    // docs/features/packages/package-model.md, Manual Transitions).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-12#packages");
    const packages = part(page, "Packages");
    await expect(
      packages.getByRole("button", {
        name: "Actions of fictional-openssl",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      packages.getByRole("button", {
        name: "Actions of fictional-zlib, SUSE:FLFO:16.0",
        exact: true,
      }),
    ).toBeVisible();
    const select = packages.getByRole("button", {
      name: "Affectedness of fictional-openssl, SUSE:FLES-15-SP7:Update: Affected",
      exact: true,
    });
    const actions = packages.getByRole("button", {
      name: "Actions of fictional-openssl, SUSE:FLES-15-SP7:Update",
      exact: true,
    });
    // Once every read of the tab has arrived, the page shows the target of
    // its anchor, which moves the controls: the clicks wait for it.
    await expectOverviewShown(page);

    await select.click();

    const values = page.getByRole("menu", {
      name: "Affectedness of fictional-openssl, SUSE:FLES-15-SP7:Update: Affected",
    });
    await expect(values.getByRole("menuitemradio")).toHaveText([
      "Analysis",
      "Affected",
      "Not affected",
      "Won't fix",
    ]);
    await expect(
      values.getByRole("menuitemradio", { name: "Affected", exact: true }),
    ).toBeChecked();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-affectedness.png");
    await page.keyboard.press("Escape");
    await expect(values).toHaveCount(0);
    await expect(select).toBeFocused();

    await actions.click();

    const menu = page.getByRole("menu", {
      name: "Actions of fictional-openssl, SUSE:FLES-15-SP7:Update",
    });
    await expect(menu.getByRole("menuitem")).toHaveText(["Exclude"]);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-track-menu.png");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(actions).toBeFocused();
  });

  test("offers an administrator, who holds admin_ticket_ops alone, only Fixed, and no menu of actions", async ({
    page,
  }) => {
    // jdoe holds the admin role, with admin_ticket_ops and without
    // manage_packages (Users; Sentinel docs/features/identity/rbac.md,
    // Predefined Roles).
    await signIn(page, "jdoe");
    await page.goto("/tickets/SNTL-12#packages");
    const packages = part(page, "Packages");
    const select = packages.getByRole("button", {
      name: "Affectedness of fictional-openssl, SUSE:FLES-15-SP7:Update: Affected",
      exact: true,
    });
    await expect(select).toBeVisible();
    // Neither the menus of actions nor Add package, which need
    // manage_packages.
    await expect(
      packages.getByRole("button", { name: /^(?:Actions of|Add package$)/ }),
    ).toHaveCount(0);
    await expectOverviewShown(page);

    await select.click();

    await expect(page.getByRole("menuitemradio")).toHaveText([
      "Affected",
      "Fixed",
    ]);
    await expectAccessible(page);
    await page.keyboard.press("Escape");

    // The popover of a Product shows its details without actions.
    await packages
      .getByRole("button", {
        name: "Fictional Linux Enterprise Server 15 SP7",
        exact: true,
      })
      .click();
    const product = page.getByRole("dialog", {
      name: "Fictional Linux Enterprise Server 15 SP7",
    });
    await expect(product).toBeFocused();
    await expect(product.getByRole("definition").first()).toHaveText(
      "Eligible",
    );
    await expect(product.getByRole("menu")).toHaveCount(0);
  });

  test("offers Add package on a Ticket without packages, suggests the maintained names that contain the term, and says that Sentinel added nothing while SMELT is unreachable, keeping the name", async ({
    page,
  }) => {
    // Adding a package queries SMELT, which the backend of the tests cannot
    // reach (compose.yaml): Add Package to Ticket answers 503
    // SMELT_UNAVAILABLE once the retries of its transport end, after about
    // 7 s, and before any write, so the test changes no data (Operating a
    // Dataset Backend; Sentinel docs/features/packages/package-model.md,
    // Adding Packages to a Ticket).
    test.slow();
    // asmith holds manage_packages, and SNTL-20, in Analysis, has no
    // package (Users; Tickets). At the anchor of the package tree, the page
    // scrolls the dates of the CVE under the compact heading, which covers
    // them, so that their masks show over neither the dialog nor the compact
    // heading.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-20#packages");
    const packages = part(page, "Packages");
    await expect(
      packages.getByText("No packages.", { exact: true }),
    ).toBeVisible();
    await expect(packages.getByRole("switch")).toHaveCount(0);
    const add = packages.getByRole("button", {
      name: "Add package",
      exact: true,
    });
    // Once every read of the tab has arrived, the page shows the target of
    // its anchor, which moves Add package: the click waits for it.
    await expectOverviewShown(page);
    const datesBox = await part(page, "CVE-2099-0020")
      .getByText("Published", { exact: true })
      .boundingBox();
    const tabsBox = await page
      .getByRole("tablist", { name: "Ticket" })
      .boundingBox();
    if (datesBox === null || tabsBox === null) {
      throw new Error("the dates of the CVE or the tabs are not shown");
    }
    expect(datesBox.y + datesBox.height).toBeLessThanOrEqual(
      tabsBox.y + tabsBox.height,
    );

    await add.click();

    const dialog = page.getByRole("dialog", { name: "Add package" });
    const field = dialog.getByRole("combobox", { name: "Package name" });
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("");
    await expectAccessible(page);

    // A term in another letter case than the maintained name, which the
    // field suggests as SMELT writes it (Maintained Package Names).
    await field.fill("imagetool");

    const names = page
      .getByRole("listbox", { name: "Package name" })
      .getByRole("option");
    await expect(names).toHaveText(["Fictional-ImageTool"]);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-add-package-suggestions.png");

    await names.first().click();

    await expect(field).toHaveValue("Fictional-ImageTool");
    await expect(names).toHaveCount(0);
    // The reads of Overview that the addition affects, which the screen
    // sends again whatever its outcome.
    const readsAgain = Promise.all(
      ["", "/actors"].map((path) =>
        page.waitForResponse(
          (response) =>
            response.request().method() === "GET" &&
            new URL(response.url()).pathname ===
              `/api/v1/tickets/SNTL-20${path}`,
        ),
      ),
    );

    const submit = dialog.getByRole("button", {
      name: "Add package",
      exact: true,
    });
    const cancel = dialog.getByRole("button", { name: "Cancel" });

    await submit.click();

    // While Sentinel tries SMELT, Add package is busy, and the dialog cannot
    // be closed.
    await expect(submit).toHaveAttribute("aria-disabled", "true");
    await expect(cancel).toBeDisabled();
    await expect(
      dialog.getByText(
        "Sentinel couldn't get the tracks and Products of this package from SMELT, so it added nothing. Try again later.",
        { exact: true },
      ),
    ).toBeVisible({ timeout: 30_000 });
    await expect(dialog.getByText(/^Reference: \S+$/)).toBeVisible();
    await expect(submit).not.toHaveAttribute("aria-disabled");
    await expect(cancel).toBeEnabled();
    await expect(field).toHaveValue("Fictional-ImageTool");
    for (const response of await readsAgain) {
      expect(response.ok()).toBe(true);
    }
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-add-package-error.png");
  });

  test("lists in Add package the maintained names that start with the term before those that only contain it, and asks before discarding the name", async ({
    page,
  }) => {
    // asmith holds manage_packages, and SNTL-12, Analyzed, has packages
    // (Users; Tickets), so Add package follows Show hidden.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-12#packages");
    const packages = part(page, "Packages");
    const add = packages.getByRole("button", {
      name: "Add package",
      exact: true,
    });
    await expect(
      page.getByRole("switch", { name: /^Show hidden/ }),
    ).toBeVisible();
    // Once every read of the tab has arrived, the page shows the target of
    // its anchor, which moves Add package: the click waits for it.
    await expectOverviewShown(page);

    await add.click();

    const dialog = page.getByRole("dialog", { name: "Add package" });
    const field = dialog.getByRole("combobox", { name: "Package name" });
    await field.fill("fictional-openssl");

    // fictional-openssl and fictional-openssl-3 start with the term, and
    // libfictional-openssl only contains it (Maintained Package Names).
    const names = page
      .getByRole("listbox", { name: "Package name" })
      .getByRole("option");
    await expect(names).toHaveText([
      "fictional-openssl",
      "fictional-openssl-3",
      "libfictional-openssl",
    ]);
    await expectAccessible(page);
    // The field closes its menu as the focus leaves it.
    await field.press("Tab");
    await expect(names).toHaveCount(0);

    await dialog.getByRole("button", { name: "Cancel" }).click();

    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(discard).toContainText(
      "The package that you entered isn't added.",
    );
    await expect(
      discard.getByRole("button", { name: "Keep editing" }),
    ).toBeFocused();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-add-package-discard.png");
    await discard.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(add).toBeFocused();
  });

  test("says in Add package how many maintained names match when it lists only some, and when none does, checks a name before sending it, and asks before a press of Cancel discards it", async ({
    page,
  }) => {
    // asmith holds manage_packages, and SNTL-20, in Analysis, has no
    // package (Users; Tickets). At the anchor of the package tree, the page
    // scrolls the dates of the CVE under the compact heading, which covers
    // them, so that their masks show over neither the dialog nor its menu.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-20#packages");
    const add = part(page, "Packages").getByRole("button", {
      name: "Add package",
      exact: true,
    });
    // Once every read of the tab has arrived, the page shows the target of
    // its anchor, which moves Add package: the click waits for it.
    await expectOverviewShown(page);
    // The additions that the page sends.
    const sent: string[] = [];
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname === "/api/v1/tickets/SNTL-20/packages"
      ) {
        sent.push(request.url());
      }
    });

    await add.click();

    const dialog = page.getByRole("dialog", { name: "Add package" });
    const field = dialog.getByRole("combobox", { name: "Package name" });
    const names = page
      .getByRole("listbox", { name: "Package name" })
      .getByRole("option");

    // Each of the 30 maintained names contains the term: the field lists the
    // first 20, those that start with it first, each group in the order of
    // the code points, so Fictional-ImageTool before the names in lower case
    // and libfictional-openssl last (Maintained Package Names; Sentinel
    // docs/features/packages/maintained-package-names.md, Search Maintained
    // Packages).
    await field.fill("fictional");

    const count = page.getByText(
      "The first 20 of 30 packages that match. Type more to narrow them.",
      { exact: true },
    );
    await expect(count).toBeVisible();
    await expect(names).toHaveCount(20);
    await expect(names.first()).toHaveText("Fictional-ImageTool");
    await expect(names.last()).toHaveText("fictional-ncurses");
    await expectAccessible(page);
    // The line follows the names, at the end of the menu.
    await count.scrollIntoViewIfNeeded();
    await expectScreenshot(page, "ticket-add-package-count.png");

    await field.fill("fictional-none");

    await expect(
      page.getByText("Sentinel knows no maintained package that matches.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(names).toHaveCount(0);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-add-package-no-match.png");

    // A name whose first character is neither a letter nor a digit, which
    // the maintained names that contain it do not change.
    await field.fill("-openssl");
    await expect(names).toHaveText([
      "fictional-openssl",
      "fictional-openssl-3",
      "libfictional-openssl",
    ]);
    // Enter without a current name closes the menu, keeping the text, and
    // then submits the form.
    await field.press("Enter");
    await expect(names).toHaveCount(0);
    await expect(field).toHaveValue("-openssl");

    await field.press("Enter");

    await expectAnnouncedFieldError(
      page,
      field,
      "Package name",
      "Enter only letters, digits, and . _ + -, starting with a letter or a digit.",
    );
    await expect(field).toHaveValue("-openssl");
    expect(sent).toEqual([]);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-add-package-check.png");

    // A press of the pointer on Cancel, which the field loses the focus to,
    // asks before discarding the name: the error stays at the field, so
    // Cancel does not move during the press.
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();

    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(discard).toContainText(
      "The package that you entered isn't added.",
    );
    await expectAccessible(page);
    await discard.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });

  test("asks for confirmation before excluding a package with maintainers of a confidential Ticket", async ({
    page,
  }) => {
    // fictional-openssh of the confidential SNTL-18, which dbrown maintains
    // and sees through it (Packages, Tracks, and Maintainers).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-18#packages");
    const actions = part(page, "Packages").getByRole("button", {
      name: "Actions of fictional-openssh",
      exact: true,
    });
    await expectOverviewShown(page);

    await actions.click();
    await page.getByRole("menuitem", { name: "Exclude…" }).click();

    const confirmation = page.getByRole("dialog", {
      name: "Exclude fictional-openssh?",
    });
    await expect(confirmation).toContainText(
      "The maintainers of fictional-openssh no longer see this confidential Ticket, unless their roles, an access grant, or another package that they maintain let them. Restore gives them this access back.",
    );
    const cancel = confirmation.getByRole("button", { name: "Cancel" });
    await expect(cancel).toBeFocused();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-exclude-package.png");

    await cancel.click();

    await expect(confirmation).toHaveCount(0);
    await expect(actions).toBeFocused();
  });

  test(
    "excludes and restores a track and a package, and changes the affectedness of a track",
    { tag: "@changes-data" },
    async ({ page }) => {
      // SNTL-11, in Analysis, whose twelve packages no other test of this
      // project relies on: every other test that opens SNTL-11, in this
      // module or in ticket-list.spec.ts, is read-only, in the project that
      // runs first. fictional-curl has its SUSE:FLES-15-SP7:Update track, in
      // Analysis, then its SUSE:FLFO:16.0 track; fictional-expat follows it
      // (Packages, Tracks, and Maintainers).
      await signIn(page, "asmith");
      await page.goto("/tickets/SNTL-11#packages");
      const packages = part(page, "Packages");
      const button = (name: string) =>
        packages.getByRole("button", { name, exact: true });
      const announced = (text: string) => announcement(page, text);
      await expectOverviewShown(page);

      // An exclusion while Show hidden is off hides the track: its outcome
      // shows in the message area, and the focus moves to the first element
      // of the tree after the track, the phases of the next track of its
      // package (docs/behaviors.md, Accessibility, Focus after an action).
      await button(
        "Actions of fictional-curl, SUSE:FLES-15-SP7:Update",
      ).click();
      await page
        .getByRole("menuitem", { name: "Exclude", exact: true })
        .click();

      await expect(
        page
          .getByRole("main")
          .getByText(
            "Track fictional-curl · SUSE:FLES-15-SP7:Update excluded.",
            { exact: true },
          ),
      ).toBeVisible();
      await expect(
        button("Actions of fictional-curl, SUSE:FLES-15-SP7:Update"),
      ).toHaveCount(0);
      await expect(
        packages.getByRole("button", {
          name: /^Phases of fictional-curl, SUSE:FLFO:16\.0: /,
        }),
      ).toBeFocused();

      // With Show hidden on, the track shows in gray with its label.
      await page.getByRole("switch", { name: "Show hidden 1" }).focus();
      await page.keyboard.press("Space");
      await expect(page).toHaveURL("/tickets/SNTL-11?hidden=shown#packages");
      const sp7 = button("Actions of fictional-curl, SUSE:FLES-15-SP7:Update");

      // An exclusion while Show hidden is on keeps the package, in gray with
      // its label, and its menu keeps the focus.
      const curl = button("Actions of fictional-curl");
      await curl.click();
      await page
        .getByRole("menuitem", { name: "Exclude", exact: true })
        .click();

      await expect(announced("Package fictional-curl excluded.")).toHaveCount(
        1,
      );
      await expect(curl).toBeFocused();
      await expect(packages.getByText("Excluded", { exact: true })).toHaveCount(
        2,
      );
      await curl.click();
      await page
        .getByRole("menuitem", { name: "Restore", exact: true })
        .click();
      await expect(announced("Package fictional-curl restored.")).toHaveCount(
        1,
      );
      await expect(packages.getByText("Excluded", { exact: true })).toHaveCount(
        1,
      );
      // The excluded track keeps Show hidden on.
      await expect(
        page.getByRole("switch", { name: "Show hidden 1" }),
      ).toBeChecked();

      // Restore includes the track again, the last hidden record: Show
      // hidden turns off and is disabled, in place of the URL, and the
      // focus stays on the menu of the track.
      await sp7.click();
      await page
        .getByRole("menuitem", { name: "Restore", exact: true })
        .click();

      await expect(
        announced("Track fictional-curl · SUSE:FLES-15-SP7:Update restored."),
      ).toHaveCount(1);
      const switchHidden = page.getByRole("switch", { name: "Show hidden 0" });
      await expect(switchHidden).toBeDisabled();
      await expect(switchHidden).not.toBeChecked();
      await expect(page).toHaveURL("/tickets/SNTL-11#packages");
      await expect(sp7).toBeFocused();

      // The affectedness of a track changes at once.
      const expat = button(
        "Affectedness of fictional-expat, SUSE:FLFO:16.0: Analysis",
      );
      await expat.click();
      await page.getByRole("menuitemradio", { name: "Not affected" }).click();

      await expect(
        announced(
          "Affectedness of fictional-expat · SUSE:FLFO:16.0 changed to Not affected.",
        ),
      ).toHaveCount(1);
      const changed = button(
        "Affectedness of fictional-expat, SUSE:FLFO:16.0: Not affected",
      );
      await expect(changed).toBeFocused();
      await expectAccessible(page);
    },
  );

  test(
    "sets Fixed with manage_packages on a Ticket without a CVE",
    { tag: "@changes-data" },
    async ({ page }) => {
      // SNTL-30, without a CVE, Analyzed through the Affected track of
      // fictional-libarchive (Tickets; Packages, Tracks, and Maintainers),
      // which no other test of this project relies on. A Fixed track of a
      // Ticket without a CVE needs no release, so SNTL-30 becomes Resolved
      // (Sentinel docs/features/tickets/tickets.md, Gate: Analyzed →
      // Resolved).
      await signIn(page, "asmith");
      await page.goto("/tickets/SNTL-30");
      await expectOverviewShown(page);
      await part(page, "Packages")
        .getByRole("button", {
          name: "Affectedness of fictional-libarchive, SUSE:FLES-15-SP7:Update: Affected",
          exact: true,
        })
        .click();
      await expect(page.getByRole("menuitemradio")).toHaveText([
        "Analysis",
        "Affected",
        "Not affected",
        "Fixed",
        "Won't fix",
      ]);

      await page.getByRole("menuitemradio", { name: "Fixed" }).click();

      await expect(
        part(page, "Packages").getByRole("button", {
          name: "Affectedness of fictional-libarchive, SUSE:FLES-15-SP7:Update: Fixed",
          exact: true,
        }),
      ).toBeVisible();
      await expect(await headingValue(page, "Status")).toHaveText("Resolved");
    },
  );

  test(
    "sets Fixed with admin_ticket_ops on a Ticket with a CVE",
    { tag: "@changes-data" },
    async ({ page }) => {
      // SNTL-26, with a CVE, whose fictional-glibc track is Affected and
      // whose fictional-libidn and fictional-libunistring tracks are Fixed
      // (Packages, Tracks, and Maintainers), which no other test of this
      // project relies on; jdoe
      // holds admin_ticket_ops alone, so a Fixed track offers no other value.
      await signIn(page, "jdoe");
      await page.goto("/tickets/SNTL-26#packages");
      await expectOverviewShown(page);
      await part(page, "Packages")
        .getByRole("button", {
          name: "Affectedness of fictional-glibc, SUSE:FLES-15-SP7:Update: Affected",
          exact: true,
        })
        .click();

      await page.getByRole("menuitemradio", { name: "Fixed" }).click();

      await expect(
        part(page, "Packages").getByText("Fixed", { exact: true }),
      ).toHaveCount(3);
      await expect(
        part(page, "Packages").getByRole("button", {
          name: /^Affectedness of/,
        }),
      ).toHaveCount(0);
      // The select that held the focus left the page, and its track stays:
      // the focus moves to the first element of the tree after the select,
      // the Product of the track (docs/behaviors.md, Accessibility, Focus
      // after an action).
      await expect(
        part(page, "Packages").getByRole("button", {
          name: "Fictional Linux Enterprise Server 15 SP7",
          exact: true,
        }),
      ).toBeFocused();
      // Fixed, the track keeps the Ticket from Resolved until Server 15 SP7,
      // which is not released, is: its line says so (Sentinel
      // docs/features/tickets/tickets.md, Gate: Analyzed → Resolved).
      const sp7 = part(page, "Packages")
        .getByRole("listitem")
        .filter({
          has: page.getByRole("button", {
            name: "Fictional Linux Enterprise Server 15 SP7",
            exact: true,
          }),
        })
        .last();
      await expect(
        sp7.getByText("Not released", { exact: true }),
      ).toBeVisible();
      await expect(await headingValue(page, "Status")).toHaveText("Analyzed");
      await expectAccessible(page);
      await expectScreenshot(page, "ticket-unreleased-product.png");
    },
  );

  test(
    "sets the eligibility of a Product by hand, returns it to automatic, and excludes and restores it",
    { tag: "@changes-data" },
    async ({ page }) => {
      // SNTL-16, Resolved, which no other test of this project relies on:
      // asmith set Server LTSS 15 SP5 of its SUSE:FLES-15-SP5:Update track,
      // Affected, as not eligible by hand, and its Server 15 SP7 is excluded,
      // so that the track has no eligible Product. Every other track and
      // package of the Ticket is hidden (Packages, Tracks, and Maintainers).
      await signIn(page, "asmith");
      await page.goto("/tickets/SNTL-16#packages");
      const packages = part(page, "Packages");
      const ltss = packages.getByRole("button", {
        name: "Fictional Linux Enterprise Server LTSS 15 SP5",
        exact: true,
      });
      const product = page.getByRole("dialog", {
        name: "Fictional Linux Enterprise Server LTSS 15 SP5",
      });
      const subject =
        "Product Fictional Linux Enterprise Server LTSS 15 SP5 of fictional-kernel · SUSE:FLES-15-SP5:Update";
      const announced = (text: string) => announcement(page, text);
      await expectOverviewShown(page);
      const status = await headingValue(page, "Status");
      await expect(status).toHaveText("Resolved");

      // Marked as eligible, the Product keeps the Ticket from Resolved.
      await ltss.click();
      await product.getByRole("menuitem", { name: "Mark as eligible" }).click();

      await expect(product).toHaveCount(0);
      await expect(ltss).toBeFocused();
      await expect(announced(`${subject} marked as eligible.`)).toHaveCount(1);
      await expect(status).toHaveText("Analyzed");

      // Returned to its automatic eligibility, it is not eligible again: the
      // SUSE score 5.5 of the CVE is below its threshold 7.0 (Product
      // Catalog; CVEs).
      await ltss.click();
      await product
        .getByRole("menuitem", { name: "Return to automatic eligibility" })
        .click();

      await expect(
        announced(
          `${subject} returned to automatic eligibility, not eligible.`,
        ),
      ).toHaveCount(1);
      await expect(status).toHaveText("Resolved");
      await expect(ltss).toBeFocused();

      // Excluded while Show hidden is off, it hides its track and its
      // package, the last that showed: the outcome shows in the message area,
      // and the tree leaves with them, so the focus moves to the screen's
      // heading (docs/behaviors.md, Accessibility, Focus after an action).
      await ltss.click();
      await product
        .getByRole("menuitem", { name: "Exclude from this track" })
        .click();

      await expect(
        page
          .getByRole("main")
          .getByText(`${subject} excluded.`, { exact: true }),
      ).toBeVisible();
      await expect(
        packages.getByText("All packages are hidden.", { exact: true }),
      ).toBeVisible();
      await expect(heading(page, "SNTL-16")).toBeFocused();
      await expectAccessible(page);

      // With Show hidden on, it shows in gray with its label, and Restore
      // includes it again.
      await page.getByRole("switch", { name: /^Show hidden/ }).focus();
      await page.keyboard.press("Space");
      await expect(page).toHaveURL("/tickets/SNTL-16?hidden=shown#packages");
      await ltss.click();
      await expect(product.getByRole("menu").getByRole("menuitem")).toHaveText([
        "Mark as eligible",
        "Restore",
      ]);
      await expectAccessible(page);
      await product.getByRole("menuitem", { name: "Restore" }).click();

      await expect(announced(`${subject} restored.`)).toHaveCount(1);
      await expect(ltss).toBeFocused();
      await expectAccessible(page);
    },
  );

  test("shows the CVSS assessments of a CVE, whose SUSE assessment sets its severity and the eligibility score, with Add SUSE assessment and Edit and Delete on the row of the SUSE assessment", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page.goto("/tickets/SNTL-16#cvss");
    await expect(cvssTable(page)).toBeVisible();

    // The SUSE assessment of CVE-2099-0016, v3.1 as the default version,
    // scores it lower than NVD's (CVEs; System Settings).
    await expect(
      await valueOf(page, "CVSS assessments", "Severity"),
    ).toHaveText(
      "Medium (5.5) from SUSE CVSS v3.1, which also sets the eligibility score of the Products",
    );
    await expect(part(page, "CVSS assessments").getByRole("term")).toHaveCount(
      1,
    );
    await expect(cvssTable(page).getByRole("columnheader")).toHaveText([
      "Provider",
      "Version",
      "Base score",
      "Vector",
      "Actions",
    ]);
    await expect(cvssTable(page).getByRole("rowheader")).toHaveText([
      "NVD",
      "v3.1",
      "SUSE",
      "v3.1",
    ]);
    await expect(cvssTable(page).getByRole("gridcell")).toHaveText([
      "7.8 High",
      "CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H",
      "",
      "5.5 Medium",
      "CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N",
      "",
    ]);
    // asmith holds manage_cvss through the vulnerability_analyst role, and
    // SNTL-16 is Resolved, a status in which Sentinel changes the SUSE
    // assessment of its CVE (Users; Tickets): Add SUSE assessment, for
    // v4.0, which SUSE lacks, and Edit and Delete on the row of the SUSE
    // assessment alone.
    await expect(cvssButton(page, "Add SUSE assessment")).toBeVisible();
    const suse = assessmentRow(page, "SUSE", "3.1");
    await expect(
      suse.getByRole("button", {
        name: "Edit SUSE assessment v3.1",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      suse.getByRole("button", {
        name: "Delete SUSE assessment v3.1",
        exact: true,
      }),
    ).toBeVisible();
    await expect(suseButtons(assessmentRow(page, "NVD", "3.1"))).toHaveCount(0);
    await expectOverviewShown(page);
    await expect(
      part(page, "CVSS assessments").getByRole("heading", { level: 2 }),
    ).toBeInViewport();
    await expectScreenshot(page, "ticket-cvss.png");
  });

  test("opens the metrics of the vector of a CVSS assessment, with a link to the calculator of FIRST", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    // The package tree of SNTL-16 with its hidden records is long enough for
    // the page to scroll the assessments to the top of the window, so that
    // the popover opens below the vector, and the dates of the CVE, whose
    // masks would show over the compact heading, above the window.
    await page.goto("/tickets/SNTL-16?hidden=shown#cvss");
    // Every read for which the anchor waits, so that the page no longer
    // scrolls by itself.
    await expectOverviewShown(page);
    const anchored = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => window.scrollBy(0, 100));
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBe(anchored + 100);
    // NVD's v3.1 assessment of CVE-2099-0016 (CVEs).
    const vector = "CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H";
    const opener = cvssTable(page).getByRole("button", {
      name: vector,
      exact: true,
    });

    await opener.click();

    const metrics = page.getByRole("dialog", { name: "NVD CVSS v3.1" });
    await expect(metrics).toBeFocused();
    await expect(metrics.getByRole("term")).toHaveText([
      "Exploitability",
      "Attack vector",
      "Attack complexity",
      "Privileges required",
      "User interaction",
      "Scope",
      "Impact",
      "Confidentiality",
      "Integrity",
      "Availability",
    ]);
    await expect(metrics.getByRole("definition").last()).toHaveText("High");
    await expect(metrics.getByText("Local", { exact: true })).toBeVisible();
    await expect(
      metrics.getByRole("link", {
        name: "Open in the FIRST calculator (another site)",
      }),
    ).toHaveAttribute(
      "href",
      `https://www.first.org/cvss/calculator/3.1#${vector}`,
    );
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-cvss-vector.png");

    await page.keyboard.press("Escape");

    await expect(metrics).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test("shows the CVSS assessments of a CVE without a SUSE assessment, and of a CVE without any", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page.goto("/tickets/SNTL-7#cvss");
    await expect(cvssTable(page)).toBeVisible();

    // NVD's v4.0 assessment of CVE-2099-0007 sets its severity, and without a
    // SUSE assessment of the default version v3.1, the eligibility score is
    // the fallback (CVEs; System Settings).
    await expect(
      await valueOf(page, "CVSS assessments", "Severity"),
    ).toHaveText("Critical (9.3) from NVD CVSS v4.0");
    await expect(
      await valueOf(page, "CVSS assessments", "Eligibility score"),
    ).toHaveText("10.0, the fallback without a SUSE CVSS v3.1 assessment");
    await expect(cvssTable(page).getByRole("rowheader")).toHaveText([
      "NVD",
      "v4.0",
    ]);
    await expectOverviewShown(page);
    await expect(
      part(page, "CVSS assessments").getByRole("heading", { level: 2 }),
    ).toBeInViewport();
    await expectScreenshot(page, "ticket-cvss-without-suse.png");
    await expectAccessible(page);

    await page.goto("/tickets/SNTL-6#cvss");

    // No source supplies CVSS data for CVE-2099-0006 (CVEs).
    await expect(
      part(page, "CVSS assessments").getByText("No CVSS assessments."),
    ).toBeVisible();
    await expect(part(page, "CVSS assessments").getByRole("grid")).toHaveCount(
      0,
    );
    await expectOverviewShown(page);
    await expectScreenshot(page, "ticket-cvss-empty.png");
  });

  test("opens Edit of the SUSE assessment on its vector as saved, with the values of NVD where they differ, and asks before discarding a change", async ({
    page,
  }) => {
    // SUSE's v3.1 assessment of CVE-2099-0016, the CVE of SNTL-16, scores
    // its integrity and its availability None, and NVD's High (CVEs).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-16#cvss");
    // Once every read of the tab has arrived, the page shows the target of
    // its anchor, which moves Edit: the click waits for it.
    await expectOverviewShown(page);
    const edit = cvssButton(page, "Edit SUSE assessment v3.1");

    await edit.click();

    // Without the tabs of the versions, its first field, Start from, has
    // the focus, on the assessment as saved.
    const dialog = suseDialog(page, "Edit SUSE assessment v3.1");
    await expect(startFrom(dialog)).toBeFocused();
    await expect(startFrom(dialog)).toHaveText("SUSE, as saved, 5.5 Medium");
    await expect(dialog.getByRole("tab")).toHaveCount(0);
    const vector = vectorField(dialog);
    await expect(vector).toHaveValue(
      "CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N",
    );
    await expect(metricValue(dialog, "Integrity", "None")).toBeChecked();
    await expect(dialog.getByText(/^NVD: /)).toHaveText([
      "NVD: High",
      "NVD: High",
    ]);

    await metricValue(dialog, "Integrity", "Low").click();

    // The choice writes the vector, and the value of NVD stays below the
    // metric, which assistive technologies read with it.
    await expect(metricValue(dialog, "Integrity", "Low")).toBeChecked();
    await expect(vector).toHaveValue(
      "CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:L/A:N",
    );
    await expect(metric(dialog, "Integrity")).toHaveAccessibleDescription(
      "NVD: High",
    );
    // Start from no longer shows the assessment as saved, whose vector the
    // form no longer holds.
    await expect(startFrom(dialog)).toHaveText("");
    // Beside Start from, the score of the new vector, as Sentinel calculates
    // it once the vector has paused.
    await expect(
      dialog.getByText("Base score 6.1, Medium", { exact: true }),
    ).toBeAttached();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-cvss-edit.png");

    await dialog.getByRole("button", { name: "Cancel" }).click();

    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(discard).toContainText(
      "Your changes to this SUSE assessment aren't saved.",
    );
    await expect(
      discard.getByRole("button", { name: "Keep editing" }),
    ).toBeFocused();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-cvss-discard.png");
    await discard.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(edit).toBeFocused();
  });

  test("asks before Back discards a change of the SUSE assessment, also to a state of the same screen, keeping the dialog, the vector, the URL, and the page where they are on Keep editing", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-16#cvss");
    await expectOverviewShown(page);
    // Show hidden adds an entry to the browser history and keeps the page
    // where it is, so that Back returns to the screen without the hidden
    // records.
    await part(page, "Packages").getByText("Show hidden 5").click();
    await expect(page).toHaveURL("/tickets/SNTL-16?hidden=shown#cvss");
    const edit = cvssButton(page, "Edit SUSE assessment v3.1");
    await edit.click();
    const dialog = suseDialog(page, "Edit SUSE assessment v3.1");
    await metricValue(dialog, "Integrity", "Low").click();
    const vector = "CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:L/A:N";
    await expect(vectorField(dialog)).toHaveValue(vector);
    await expectAccessible(page);
    const scrolled = await page.evaluate(() => window.scrollY);
    expect(scrolled).toBeGreaterThan(0);

    await page.evaluate(() => {
      history.back();
    });

    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(discard).toContainText(
      "Your changes to this SUSE assessment aren't saved.",
    );
    await expect(
      discard.getByRole("button", { name: "Keep editing" }),
    ).toBeFocused();
    await expectAccessible(page);
    await discard.getByRole("button", { name: "Keep editing" }).click();
    await expect(discard).toHaveCount(0);
    await expect(page).toHaveURL("/tickets/SNTL-16?hidden=shown#cvss");
    await expect(vectorField(dialog)).toHaveValue(vector);
    await expect(
      page.getByRole("switch", { name: "Show hidden 5" }),
    ).toBeChecked();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);

    await page.evaluate(() => {
      history.back();
    });
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL("/tickets/SNTL-16#cvss");
    await expect(
      page.getByRole("switch", { name: "Show hidden 5" }),
    ).not.toBeChecked();
    await expect(cvssTable(page)).toContainText(
      "CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N",
    );
  });

  test("opens Add SUSE assessment on the default version, and starts another version from the assessment of another provider", async ({
    page,
  }) => {
    // CVE-2099-0007, the CVE of SNTL-7, which is New, has NVD's v4.0
    // assessment alone, and the default CVSS version is v3.1 (Tickets;
    // CVEs; System Settings).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-7#cvss");
    await expectOverviewShown(page);
    const add = cvssButton(page, "Add SUSE assessment");

    await add.click();

    // On the tab of the default version, which SUSE lacks; no other
    // provider has a v3.1 assessment to start from, so the first field of
    // the form, which has the focus, is the first metric.
    const dialog = suseDialog(page);
    const v31 = dialog.getByRole("tab", {
      name: "CVSS v3.1, the default version",
      exact: true,
    });
    await expect(v31).toHaveAttribute("aria-selected", "true");
    await expect(dialog.getByRole("radiogroup")).toHaveCount(8);
    await expect(startFrom(dialog)).toHaveCount(0);
    await expect(
      metricValue(dialog, "Attack vector", "Physical"),
    ).toBeFocused();
    await expect(vectorField(dialog)).toHaveValue("");
    await expectAccessible(page);

    await dialog.getByRole("tab", { name: "CVSS v4.0", exact: true }).click();

    await expect(dialog.getByRole("radiogroup")).toHaveCount(11);
    await chooseStart(page, dialog, "NVD, 9.3 Critical");
    const vector = vectorField(dialog);
    await expect(vector).toHaveValue(
      "CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N",
    );
    await expect(
      metricValue(dialog, "Confidentiality Vulnerable system", "High"),
    ).toBeChecked();
    await expect(dialog.getByText(/^NVD: /)).toHaveCount(0);

    await metricValue(dialog, "Attack requirements", "Present").click();

    await expect(vector).toHaveValue(
      "CVSS:4.0/AV:N/AC:L/AT:P/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N",
    );
    await expect(
      metric(dialog, "Attack requirements"),
    ).toHaveAccessibleDescription("NVD: None");
    await expect(startFrom(dialog)).toHaveText("");
    await expect(
      dialog.getByText("Base score 9.2, Critical", { exact: true }),
    ).toBeAttached();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-cvss-add.png");

    await dialog.getByRole("button", { name: "Cancel" }).click();

    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(discard).toContainText(
      "The SUSE assessment that you entered isn't added.",
    );
    await discard.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(add).toBeFocused();
  });

  test("says in Add SUSE assessment that SUSE already has an assessment of a version, also for a vector of that version entered on another tab, without sending it", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-16#cvss");
    await expectOverviewShown(page);
    // The changes of the SUSE assessment of CVE-2099-0016 that the page
    // sends.
    const sent: string[] = [];
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith("/api/v1/cves/CVE-2099-0016/cvss/suse")) {
        sent.push(`${request.method()} ${pathname}`);
      }
    });

    await cvssButton(page, "Add SUSE assessment").click();

    // On v4.0, since SUSE has the v3.1 assessment of CVE-2099-0016 (CVEs),
    // with the focus on the first metric: no other provider has a v4.0
    // assessment to start from.
    const dialog = suseDialog(page);
    const v40 = dialog.getByRole("tab", { name: "CVSS v4.0", exact: true });
    await expect(v40).toHaveAttribute("aria-selected", "true");
    await expect(startFrom(dialog)).toHaveCount(0);
    await expect(
      metricValue(dialog, "Attack vector", "Physical"),
    ).toBeFocused();
    const submit = dialog.getByRole("button", {
      name: "Add SUSE assessment",
      exact: true,
    });

    const v31 = dialog.getByRole("tab", {
      name: "CVSS v3.1, the default version",
      exact: true,
    });
    // The tooltip of its mark, under the pointer, says what the default
    // version is.
    await v31.hover();
    await expect(page.getByRole("tooltip")).toHaveText(
      "The default CVSS version: its SUSE assessment also sets the eligibility score of the Products.",
    );

    await v31.click();

    const taken = dialog.getByText(
      "SUSE already has a CVSS v3.1 assessment: Edit in its row of the table changes it.",
      { exact: true },
    );
    await expect(taken).toBeVisible();
    await expect(vectorField(dialog)).toHaveCount(0);
    await expect(submit).toBeDisabled();
    await expectAccessible(page);
    // The pointer leaves the tab, whose tooltip hides, so that the reference
    // shows the tab without it.
    await taken.hover();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expectScreenshot(page, "ticket-cvss-add-taken.png");

    await v40.click();
    const vector = vectorField(dialog);
    // NVD's v3.1 vector of CVE-2099-0016.
    await vector.fill("CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H");
    await submit.click();

    await expect(
      dialog.getByText(
        "SUSE already has a CVSS v3.1 assessment: edit it in its row.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      announcement(
        page,
        "Vector: SUSE already has a CVSS v3.1 assessment: edit it in its row.",
      ),
    ).toBeAttached();
    await expect(submit).toBeFocused();
    expect(sent).toEqual([]);
    // Neither is the vector scored.
    await expect(
      dialog.getByText(
        "No score. SUSE already has a CVSS v3.1 assessment: edit it in its row.",
        { exact: true },
      ),
    ).toBeAttached();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-cvss-add-error.png");
  });

  test("asks for confirmation of Delete of the SUSE assessment, which says that the eligibility score becomes the fallback and that the Ticket returns to Analysis, and keeps the assessment on Cancel", async ({
    page,
  }) => {
    // SNTL-16 is Resolved, and its SUSE assessment, of the default version
    // v3.1, is the only one of its CVE (Tickets; CVEs; System Settings), so
    // that without it the eligibility score is the fallback, and Delete
    // returns the Ticket to Analysis.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-16#cvss");
    await expectOverviewShown(page);
    const remove = cvssButton(page, "Delete SUSE assessment v3.1");

    await remove.click();

    const confirmation = page.getByRole("dialog", {
      name: "Delete SUSE assessment v3.1?",
      exact: true,
    });
    await expect(confirmation).toContainText(
      "Sentinel calculates the severity of the CVE again from the other assessments, and the eligibility of the Products, which can change the priority and the deadlines of the Ticket. Without a SUSE CVSS v3.1 assessment, the eligibility score of the Products is the fallback 10.0. As the last SUSE assessment of the CVE, it also returns the Ticket to Analysis. This can't be undone.",
    );
    await expect(
      confirmation.getByRole("button", {
        name: "Delete SUSE assessment",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      confirmation.getByRole("button", { name: "Cancel" }),
    ).toBeFocused();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-cvss-delete.png");

    await confirmation.getByRole("button", { name: "Cancel" }).click();

    await expect(confirmation).toHaveCount(0);
    await expect(remove).toBeFocused();
    await expect(cvssTable(page).getByRole("rowheader")).toHaveText([
      "NVD",
      "v3.1",
      "SUSE",
      "v3.1",
    ]);
  });

  test(
    "adds the SUSE assessment of a CVE once Sentinel accepts its vector, which assigns the Ticket and moves it to Analysis, staying open on the other version that holds input, then edits it and deletes it, after which the table moves the focus to the same cell of the row before it",
    { tag: "@changes-data" },
    async ({ page }) => {
      // SNTL-24, New and unassigned, without packages, whose CVE-2099-0022
      // has NVD's v3.1 assessment alone, and no other test of this project
      // opens it, so its CVSS assessments, its status, its assignee, and its
      // audit log are this test's own (Tickets; CVEs). An effective change
      // of the SUSE assessment by an analyst assigns an unassigned New
      // Ticket to them and moves it to Analysis (Sentinel
      // docs/features/tickets/cvss-scoring.md, Assessment Persistence and
      // Ticket Status).
      await signIn(page, "asmith");
      await page.goto("/tickets/SNTL-24");
      await expectOverviewShown(page);
      const status = await headingValue(page, "Status");
      const assignee = await detail(page, "Assignee");
      await expect(status).toHaveText("New");
      await expect(assignee).toHaveText("Unassigned");
      const add = cvssButton(page, "Add SUSE assessment");

      await add.click();

      // On the default version, with the focus on the first field of the
      // form, Start from, which offers NVD's assessment.
      const dialog = suseDialog(page);
      await expect(
        dialog.getByRole("tab", {
          name: "CVSS v3.1, the default version",
          exact: true,
        }),
      ).toHaveAttribute("aria-selected", "true");
      await expect(startFrom(dialog)).toBeFocused();
      await chooseStart(page, dialog, "NVD, 7.5 High");
      const vector = vectorField(dialog);
      await expect(vector).toHaveValue(
        "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H",
      );
      // With a Temporal metric, which Sentinel refuses with 422
      // CVSS_INVALID_VECTOR (Sentinel docs/features/tickets/cvss-scoring.md,
      // Input Rules).
      await expect(
        dialog.getByText("Base score 7.5, High", { exact: true }),
      ).toBeAttached();
      const temporal = "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H/E:P";
      await vector.fill(temporal);

      // Sentinel's read of its score rejects it, which the field says
      // before the form is submitted.
      const rejected = dialog.getByText(
        "Sentinel doesn't accept this vector. Enter a complete CVSS v3.1 Base vector.",
        { exact: true },
      );
      await expect(rejected).toBeVisible();
      await expect(
        dialog.getByText("No score. Sentinel doesn't accept this vector.", {
          exact: true,
        }),
      ).toBeAttached();
      await expectAccessible(page);
      const submit = dialog.getByRole("button", {
        name: "Add SUSE assessment",
        exact: true,
      });
      await submit.click();

      // Save checks the vector, announces the error, and keeps the focus
      // (docs/behaviors.md, Accessibility, Announcements).
      await expect(rejected).toBeVisible();
      await expect(
        announcement(
          page,
          "Vector: Sentinel doesn't accept this vector. Enter a complete CVSS v3.1 Base vector.",
        ),
      ).toBeAttached();
      await expect(submit).toBeFocused();
      await expect(vector).toHaveValue(temporal);

      // A choice of a metric writes the vector of the metrics chosen,
      // without the Temporal metric.
      await metricValue(dialog, "Attack vector", "Local").click();
      const added = "CVSS:3.1/AV:L/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H";
      await expect(vector).toHaveValue(added);
      await expect(rejected).toHaveCount(0);
      await expect(
        dialog.getByText("Base score 6.2, Medium", { exact: true }),
      ).toBeAttached();
      // The tab of v4.0, which SUSE lacks too, holds input as well.
      const v40 = dialog.getByRole("tab", { name: "CVSS v4.0", exact: true });
      await v40.click();
      await metricValue(dialog, "Attack vector", "Network").click();
      await expect(vector).toHaveValue("CVSS:4.0/AV:N");
      await dialog
        .getByRole("tab", { name: "CVSS v3.1, the default version" })
        .click();
      await expect(vector).toHaveValue(added);
      await submit.click();

      // The dialog stays open on v4.0, whose input it keeps, and says what it
      // added, with the focus on its action. The reads after the change, of
      // the assessments and of the Ticket, have arrived before anything is
      // pointed at again.
      await expect(
        dialog.getByText("SUSE assessment v3.1 added.", { exact: true }),
      ).toBeVisible();
      await expect(v40).toHaveAttribute("aria-selected", "true");
      await expect(vector).toHaveValue("CVSS:4.0/AV:N");
      await expect(submit).toBeFocused();
      const suse = assessmentRow(page, "SUSE", "3.1");
      await expect(
        suse.getByRole("button", { name: added, exact: true }),
      ).toBeVisible();
      await expect(
        await valueOf(page, "CVSS assessments", "Severity"),
      ).toHaveText(
        / from SUSE CVSS v3\.1, which also sets the eligibility score of the Products$/,
      );
      await expect(status).toHaveText("Analysis");
      await expect(assignee).toHaveText("Alice Smith");
      await expectAccessible(page);
      await expectScreenshot(page, "ticket-cvss-add-stays-open.png");

      await dialog.getByRole("button", { name: "Cancel" }).click();
      await page
        .getByRole("dialog", { name: "Discard changes?" })
        .getByRole("button", { name: "Discard", exact: true })
        .click();

      await expect(dialog).toHaveCount(0);
      // Add SUSE assessment stays, for v4.0, which SUSE lacks.
      await expect(add).toBeFocused();

      await cvssButton(page, "Edit SUSE assessment v3.1").click();

      const edit = suseDialog(page, "Edit SUSE assessment v3.1");
      await expect(startFrom(edit)).toBeFocused();
      await expect(vectorField(edit)).toHaveValue(added);
      await metricValue(edit, "Availability", "Low").click();
      const edited = "CVSS:3.1/AV:L/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:L";
      await expect(vectorField(edit)).toHaveValue(edited);
      await edit.getByRole("button", { name: "Save", exact: true }).click();

      await expect(edit).toHaveCount(0);
      await expect(
        suse.getByRole("button", { name: edited, exact: true }),
      ).toBeVisible();
      await expect(
        suse.getByRole("button", { name: added, exact: true }),
      ).toHaveCount(0);
      await expect(
        cvssStatus(page, "SUSE assessment v3.1 changed."),
      ).toHaveCount(1);
      await expect(cvssButton(page, "Edit SUSE assessment v3.1")).toBeFocused();

      await cvssButton(page, "Delete SUSE assessment v3.1").click();

      // The assessment is of the default version, so without it the
      // eligibility score is the fallback; SNTL-24 is in Analysis, so Delete
      // does not return it there.
      const confirmation = page.getByRole("dialog", {
        name: "Delete SUSE assessment v3.1?",
        exact: true,
      });
      await expect(confirmation).toContainText(
        "Sentinel calculates the severity of the CVE again from the other assessments, and the eligibility of the Products, which can change the priority and the deadlines of the Ticket. Without a SUSE CVSS v3.1 assessment, the eligibility score of the Products is the fallback 10.0. This can't be undone.",
      );
      await confirmation
        .getByRole("button", { name: "Delete SUSE assessment", exact: true })
        .click();

      await expect(confirmation).toHaveCount(0);
      await expect(suse).toHaveCount(0);
      await expect(cvssTable(page).getByRole("rowheader")).toHaveText([
        "NVD",
        "v3.1",
      ]);
      await expect(
        cvssStatus(page, "SUSE assessment v3.1 deleted."),
      ).toHaveCount(1);
      // No row follows the deleted one: the table moves the focus to the
      // same cell of the row before it, the cell of the actions, which holds
      // no control on the row of NVD (docs/behaviors.md, Accessibility, Focus
      // after an action).
      await expect(
        assessmentRow(page, "NVD", "3.1").getByRole("gridcell").last(),
      ).toBeFocused();
    },
  );

  test("shows the sources of a CVE, with a failing source, every source disabled and so without Refetch", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page.goto("/tickets/SNTL-6#sources");

    // CVE-2099-0006 was first ingested from MITRE, and the last run of the
    // NVD fetcher failed on it; no other source has fetched it, and every
    // fetcher is disabled after the load, so even an analyst has no source
    // to refetch (CVEs; Fetcher Runs and CVE Source Records; Fetchers;
    // Operating a Dataset Backend). The name of each status follows the name
    // of its source for assistive technologies.
    await expect(sources(page).getByRole("listitem")).toHaveText([
      notAttempted("SUSE Bugzilla"),
      notAttempted("EPSS"),
      notAttempted("GHSA"),
      notAttempted("Linux Kernel CNA"),
      notAttempted("CISA KEV"),
      new RegExp(
        String.raw`^MITRE\s*Success\s*Disabled\s*Last attempt ${DATE_TIME}$`,
      ),
      new RegExp(
        String.raw`^NVD\s*Failure\s*Disabled\s*Last attempt ${DATE_TIME}\s*Failing since ${DATE_TIME}$`,
      ),
      notAttempted("OSV"),
      notAttempted("Red Hat"),
    ]);
    await expect(sources(page).getByRole("button")).toHaveCount(0);
    // ticket-cvss-empty.png shows the same screen with its failing source.
    await expect(
      sources(page).getByRole("heading", {
        level: 2,
        name: "Sources of the CVE",
      }),
    ).toBeInViewport();
  });

  test("keeps the compact heading at the top of the window while the page scrolls", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 400 });
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-10");
    const title = heading(page, "SNTL-10");
    await expect(title).toBeVisible();

    await page.mouse.move(640, 300);
    await page.mouse.wheel(0, 300);

    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);
    await expect(title).toHaveCSS("font-size", "16px");
    await expect
      .poll(async () => (await title.boundingBox())?.y ?? -1)
      .toBeGreaterThanOrEqual(0);
  });

  test("leaves the page where it is as the keyboard and a click move the focus onto Actions and the tabs of the compact heading, on Overview and on Audit log", async ({
    page,
  }) => {
    // SNTL-12, Analyzed, on which asmith has Actions, and whose audit log is
    // longer than the window (Tickets; References; Packages, Tracks, and
    // Maintainers).
    await page.setViewportSize({ width: 1280, height: 400 });
    await signIn(page, "asmith");
    const title = heading(page, "SNTL-12");
    const actions = actionsButton(page, "SNTL-12");
    const scrollY = () => page.evaluate(() => window.scrollY);
    // The two frames after an event, in which React renders what it set and
    // runs the effects of that render, such as the scroll of React Aria to
    // the tab that an arrow key focuses.
    const nextFrames = () =>
      page.evaluate(
        () =>
          new Promise<void>((done) => {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                done();
              });
            });
          }),
      );
    // Each tab, and the arrow key to the tab beside it.
    for (const [path, name, arrow, next] of [
      ["/tickets/SNTL-12", "Overview", "ArrowRight", "References"],
      [
        "/tickets/SNTL-12/audit-log",
        "Audit log",
        "ArrowLeft",
        "Affected versions",
      ],
    ] as const) {
      await page.goto(path);
      if (name === "Overview") {
        await expectOverviewShown(page);
      } else {
        await expect(event(page, "Bob Wilson assigned")).toBeVisible();
      }
      await page.evaluate(() => {
        window.scrollTo(0, 200);
      });
      await expect.poll(scrollY).toBe(200);
      await expect(title).toHaveCSS("font-size", "16px");
      const tab = page.getByRole("tab", { name, exact: true });
      // Once the scroll padding at the top of the page, the height of the
      // compact heading alone, and the scroll margins of the elements of the
      // compact heading, have followed its height, which ends with the tabs
      // (src/components/fixed-top.ts).
      await expect
        .poll(async () => {
          const box = await tab.boundingBox();
          const padding = await page.evaluate(() =>
            Number.parseFloat(
              getComputedStyle(document.documentElement).scrollPaddingTop,
            ),
          );
          return box === null
            ? Infinity
            : Math.abs(box.y + box.height - padding);
        })
        .toBeLessThanOrEqual(1);
      await nextFrames();
      // The focus starts on the tab, where the page is.
      await tab.evaluate((element) => {
        if (element instanceof HTMLElement) {
          element.focus({ preventScroll: true });
        }
      });
      await expect(tab).toBeFocused();

      await page.keyboard.press("Shift+Tab");

      await expect(actions).toBeFocused();
      expect(await scrollY()).toBe(200);

      await page.keyboard.press("Tab");

      await expect(tab).toBeFocused();
      expect(await scrollY()).toBe(200);

      await page.keyboard.press(arrow);

      await expect(
        page.getByRole("tab", { name: next, exact: true }),
      ).toBeFocused();
      await nextFrames();
      expect(await scrollY()).toBe(200);
      await expect(page).toHaveURL(path);

      // A click, before which Playwright scrolls Actions into view, and the
      // return of the focus to Actions as its menu closes.
      await actions.click();

      await expect(actionsMenu(page, "SNTL-12")).toBeVisible();
      expect(await scrollY()).toBe(200);
      await expectAccessible(page);
      await page.keyboard.press("Escape");
      await expect(actions).toBeFocused();
      await nextFrames();
      expect(await scrollY()).toBe(200);
    }
  });

  test("opens the assignee picker of a Ticket from its details, with the users who can be its assignee, and closes it without a change", async ({
    page,
  }) => {
    // SNTL-12 is assigned to asmith. The users who can be the assignee of a
    // non-confidential Ticket are the active analysts who are not bot
    // accounts: asmith, bwilson, and cwhite, a restricted analyst (Users;
    // Tickets).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-12");
    await expectOverviewShown(page);
    const pencil = part(page, "Details").getByRole("button", {
      name: "Edit assignee",
    });
    const popover = page.getByRole("dialog", { name: "Assignee" });
    const options = popover.getByRole("option");

    await withFixedDates(page, async () => {
      await pencil.click();
      await expect(options).toHaveText([
        "Unassign yourself",
        "Alice Smith You @asmith",
        "Bob Wilson @bwilson",
        "Carol White @cwhite",
      ]);
      await expectScreenshot(page, "ticket-assignee.png");
    });
    await expect(
      popover.getByRole("searchbox", { name: "Search users" }),
    ).toBeFocused();
    await expect(
      popover.getByRole("option", { name: "Alice Smith You @asmith" }),
    ).toHaveAttribute("aria-selected", "true");
    await expectAccessible(page);

    // From 2 characters, the users that match.
    await page.keyboard.type("bo");
    await expect(options).toHaveText(["Bob Wilson @bwilson"]);
    await expectAccessible(page);

    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(popover).toHaveCount(0);
    await expect(pencil).toBeFocused();
    await expect(await detail(page, "Assignee")).toHaveText("Alice Smith");
  });

  test("lists only the users who can be the assignee of a confidential Ticket", async ({
    page,
  }) => {
    // SNTL-18 is confidential: cwhite, a restricted analyst, sees it through
    // an access grant but cannot be its assignee (Tickets; Embargoes).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-18");
    await expectOverviewShown(page);

    await part(page, "Details")
      .getByRole("button", { name: "Edit assignee" })
      .click();

    await expect(
      page.getByRole("dialog", { name: "Assignee" }).getByRole("option"),
    ).toHaveText([
      "Unassign yourself",
      "Alice Smith You @asmith",
      "Bob Wilson @bwilson",
    ]);
    await expectAccessible(page);
  });

  test(
    "assigns a New Ticket to the signed-in user, which moves it to Analysis, then returns it to the queue, then assigns it to a colleague",
    { tag: "@changes-data" },
    async ({ page }) => {
      // SNTL-23, New and unassigned, which no other test of this project
      // opens, so its assignee, its status, and its audit log are this
      // test's own (Tickets). An assignment moves a New Ticket to Analysis;
      // a self-unassignment keeps its status (Sentinel
      // docs/features/tickets/tickets.md, Assign Ticket; Self-Unassignment).
      await signIn(page, "asmith");
      await page.goto("/tickets/SNTL-23");
      await expectOverviewShown(page);
      const assignee = await detail(page, "Assignee");
      const status = await headingValue(page, "Status");
      await expect(assignee).toHaveText("Unassigned");
      await expect(status).toHaveText("New");
      const pencil = part(page, "Details").getByRole("button", {
        name: "Edit assignee",
      });
      const popover = page.getByRole("dialog", { name: "Assignee" });
      const announced = (text: string) => announcement(page, text);

      // The popover of an unassigned Ticket offers no Unassign yourself.
      await pencil.click();
      await expect(popover.getByRole("option")).toHaveText([
        "Alice Smith You @asmith",
        "Bob Wilson @bwilson",
        "Carol White @cwhite",
      ]);
      await expectAccessible(page);
      await popover
        .getByRole("option", { name: "Alice Smith You @asmith" })
        .click();

      await expect(popover).toHaveCount(0);
      await expect(pencil).toBeFocused();
      await expect(assignee).toHaveText("Alice Smith");
      await expect(status).toHaveText("Analysis");
      await expect(announced("Assigned to you.")).toHaveCount(1);

      await pencil.click();
      await expect(popover.getByRole("option")).toHaveText([
        "Unassign yourself",
        "Alice Smith You @asmith",
        "Bob Wilson @bwilson",
        "Carol White @cwhite",
      ]);
      await expectAccessible(page);
      await popover.getByRole("option", { name: "Unassign yourself" }).click();

      await expect(popover).toHaveCount(0);
      await expect(assignee).toHaveText("Unassigned");
      await expect(status).toHaveText("Analysis");
      await expect(announced("You're no longer the assignee.")).toHaveCount(1);

      await pencil.click();
      await popover
        .getByRole("option", { name: "Bob Wilson @bwilson" })
        .click();

      await expect(popover).toHaveCount(0);
      await expect(assignee).toHaveText("Bob Wilson");
      await expect(announced("Assigned to Bob Wilson.")).toHaveCount(1);
      await expectAccessible(page);
    },
  );
});

// The timeline of the tab Audit log: the events of each day as a list.
function events(page: Page) {
  return page
    .getByRole("tabpanel", { name: "Audit log" })
    .getByRole("listitem");
}

// The event of the timeline whose sentence holds the text.
function event(page: Page, text: string) {
  return events(page).filter({ hasText: text });
}

test.describe("the audit log", () => {
  test("shows the events of a Ticket as a timeline, from the tab Audit log", async ({
    page,
  }) => {
    // SNTL-12: bwilson assigns it to asmith and overrides its priority;
    // asmith adds, edits, and deletes its references, adds its packages, of
    // which the system adds the maintainers, and sets their tracks to
    // AFFECTED (Sentinel docs/features/platform/example-dataset.md, Tickets;
    // References; Packages, Tracks, and Maintainers).
    await signIn(page);
    await page.goto("/tickets/SNTL-12");
    await expect(heading(page, "SNTL-12")).toBeVisible();

    await page.getByRole("tab", { name: "Audit log" }).click();

    await expect(page).toHaveURL("/tickets/SNTL-12/audit-log");
    await expect(
      page.getByRole("tab", { name: "Audit log", selected: true }),
    ).toBeVisible();
    await expect(
      event(page, "Bob Wilson assigned the Ticket to @asmith"),
    ).toBeVisible();
    await expect(
      event(page, "Bob Wilson overrode the priority from P3 to P1"),
    ).toBeVisible();
    await expect(
      event(page, "System added the maintainer @dbrown to fictional-openssl"),
    ).toBeVisible();
    await expect(
      event(
        page,
        "Alice Smith set fictional-zlib · SUSE:FLFO:16.0 from Analysis to Affected",
      ),
    ).toBeVisible();
    await expect(
      event(page, "Alice Smith deleted the reference").getByRole("link", {
        name: "https://lists.example.com/fictional-openssl/2099-0012 (another site)",
      }),
    ).toBeVisible();
    // The actor of an event is a link to the user's page; System, and a user
    // whom a sentence names by the username, are not links.
    const actor = event(
      page,
      "Bob Wilson assigned the Ticket to @asmith",
    ).getByRole("link");
    await expect(actor).toHaveAccessibleName("Bob Wilson");
    await expect(actor).toHaveAttribute("href", "/users/bwilson");
    await expect(
      event(
        page,
        "System added the maintainer @dbrown to fictional-openssl",
      ).getByRole("link"),
    ).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
    await expectScreenshot(page, "ticket-audit-log.png");
  });

  test("shows the preview of the actor of an event once the pointer rests on it, a bot account with the label Bot and its role, and the actor leads to the user's page", async ({
    page,
  }) => {
    // security-scanner, a bot account and a restricted analyst, adds the
    // reference of SNTL-10 (Users; References).
    await signIn(page);
    await page.goto("/tickets/SNTL-10/audit-log");
    await expect(heading(page, "SNTL-10")).toBeVisible();
    const actor = event(
      page,
      "Bot added the reference https://scanner.example.com/findings/CVE-2099-0010",
    ).getByRole("link", { name: "Security Scanner Bot", exact: true });
    await expect(actor).toHaveAttribute("href", "/users/security-scanner");
    await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
    const preview = userPreview(page, "Security Scanner");
    await pointerAway(page);

    // The preview takes its place below the actor as it shows, so it shows
    // while the times of the events have their fixed widths.
    await withFixedDates(page, async () => {
      await actor.hover();
      await expect(previewRoles(preview)).toHaveText(["Restricted analyst"]);
      await expectScreenshot(page, "ticket-audit-log-user-preview.png");
    });

    await expect(
      preview.getByText("@security-scanner", { exact: true }),
    ).toBeVisible();
    await expect(preview.getByText("Bot", { exact: true })).toBeVisible();
    await expect(preview).not.toBeFocused();
    await expectAccessible(page);

    await actor.click();

    // The page of the user leads jdoe, who holds manage_users, to its first
    // tab, Profile (docs/screens/user.md, Navigation).
    await expect(page).toHaveURL("/users/security-scanner/profile");
    await expect(heading(page, "Security Scanner")).toBeFocused();
  });

  test("names what established the release of a Product, with its date where its evidence has a time", async ({
    page,
  }) => {
    // Product release detection records a release of each kind of evidence
    // on SNTL-14: an advisory, the track release of RR 900003, the GA of a
    // Product, whose pool ships the build of RR 900003, and the GA project of
    // a codestream, the last two without a time (Tickets). The dataset
    // computes the times from the instant of its load.
    await signIn(page);
    await page.goto("/tickets/SNTL-14/audit-log");
    await expect(heading(page, "SNTL-14")).toBeVisible();

    const released = (
      product: string,
      track: string,
      rest: string,
      packageName = "fictional-libxml",
    ) =>
      events(page).filter({
        hasText: new RegExp(
          `System recorded the release of ${product} of ${packageName} · ${track}${rest}`,
        ),
      });
    await expect(
      released(
        "Fictional Linux Enterprise Server 15 SP7",
        "SUSE:FLES-15-SP7:Update",
        " on \\d{1,2} \\w{3} \\d{4}, \\d{2}:\\d{2}, in SUSE-SU-2099:0001-1",
      ),
    ).toHaveCount(1);
    await expect(
      released(
        "Fictional Linux Enterprise Server LTSS 15 SP5",
        "SUSE:FLES-15-SP7:Update",
        " on \\d{1,2} \\w{3} \\d{4}, \\d{2}:\\d{2}, in RR 900003",
      ),
    ).toHaveCount(1);
    await expect(
      released(
        "Fictional Linux Enterprise Server 17.0",
        "SUSE:FLES-15-SP7:Update",
        ", in the Product's GA, from RR 900003",
      ),
    ).toHaveCount(1);
    await expect(
      released(
        "Fictional Linux Enterprise Micro 6.2",
        "SUSE:FLES-Micro-6.2:Update",
        ", in SUSE:FLES-Micro-6.2:GA",
      ),
    ).toHaveCount(1);

    // On SNTL-26, the release of the Git track of fictional-libidn by an
    // advisory, and by a shipped build of the same advisory, without a time,
    // and of the Git track of fictional-libunistring by the changelogs of the
    // builds that a repository of Server 16.0 ships, without a time
    // (Tickets).
    await page.goto("/tickets/SNTL-26/audit-log");
    await expect(heading(page, "SNTL-26")).toBeVisible();
    await expect(
      released(
        "Fictional Linux Enterprise Micro 6.2",
        "SUSE:FLFO:16\\.0",
        " on \\d{1,2} \\w{3} \\d{4}, \\d{2}:\\d{2}, in SUSE-FLES-Micro-6\\.2-1",
        "fictional-libidn",
      ),
    ).toHaveCount(1);
    await expect(
      released(
        "Fictional Linux Enterprise Server 16\\.0",
        "SUSE:FLFO:16\\.0",
        ", in a shipped build, from SUSE-FLES-Micro-6\\.2-1",
        "fictional-libidn",
      ),
    ).toHaveCount(1);
    await expect(
      released(
        "Fictional Linux Enterprise Server 16\\.0",
        "SUSE:FLFO:16\\.0",
        ", in the changelogs of the builds of SUSE:Products:FLES:16\\.0:x86_64",
        "fictional-libunistring",
      ),
    ).toHaveCount(1);
  });

  test("filters the events by actor and kind, with the signed-in user first as You", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-12/audit-log");
    await expect(event(page, "Bob Wilson assigned")).toBeVisible();

    await page.getByRole("button", { name: "Filters" }).click();
    const filters = page.getByRole("dialog", { name: "Filters" });
    // From shows the day of the first event once its read has arrived.
    await expect(filters.getByRole("group", { name: "From" })).toHaveText(
      /^\d{2}\/\d{2}\/\d{4}$/,
    );
    await filters.getByRole("button", { name: /Actor/ }).click();
    const options = page.getByRole("listbox").getByRole("option");
    await expect(options).toHaveText([
      "Any actor",
      "System",
      "Alice Smith You @asmith",
      "Bob Wilson @bwilson",
    ]);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-audit-log-actors.png");

    await options.filter({ hasText: "Alice Smith" }).click();
    await filters
      .getByRole("group", { name: "Kind" })
      .getByText("References", { exact: true })
      .click();
    await expect(
      filters.getByRole("button", { name: /^Alice Smith.*Actor$/ }),
    ).toBeVisible();
    await expect(
      filters.getByRole("checkbox", { name: "References" }),
    ).toBeChecked();
    await expect(page).toHaveURL(/actor=[0-9a-f-]{36}&kind=references$/);
    // While the popover is open, the announcer of the page says what the
    // timeline shows once the filtered events arrive.
    await expect(filters).toBeVisible();
    await expect(announcement(page, / events?$/)).toHaveCount(1);
    await expectAccessible(page);
    await page.keyboard.press("Escape");

    await expect(page).toHaveURL(
      new RegExp(
        String.raw`/tickets/SNTL-12/audit-log\?actor=[0-9a-f-]{36}&kind=references$`,
      ),
    );
    await expect(event(page, "Alice Smith added the reference")).toHaveCount(3);
    await expect(event(page, "Bob Wilson")).toHaveCount(0);
    await expect(event(page, "System")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Filters 2 applied" }),
    ).toBeVisible();
    await expectScreenshot(page, "ticket-audit-log-filtered.png");
  });

  test("searches the values of the events, and shows a bot account as such", async ({
    page,
  }) => {
    // security-scanner, a bot account, adds the reference of SNTL-10
    // (References).
    await signIn(page);
    await page.goto("/tickets/SNTL-10/audit-log");
    await expect(
      event(
        page,
        "Bot added the reference https://scanner.example.com/findings/CVE-2099-0010",
      ),
    ).toBeVisible();
    await expectAccessible(page);

    await page.goto("/tickets/SNTL-12/audit-log");
    await expect(event(page, "Bob Wilson assigned")).toBeVisible();
    const search = page.getByRole("searchbox", { name: "Search events" });
    await search.fill("fictional-zlib");
    await search.press("Enter");

    await expect(page).toHaveURL(
      "/tickets/SNTL-12/audit-log?search=fictional-zlib",
    );
    await expect(
      event(
        page,
        "Alice Smith set fictional-zlib · SUSE:FLFO:16.0 from Analysis to Affected",
      ),
    ).toBeVisible();
    await expect(event(page, "fictional-openssl")).toHaveCount(0);
  });

  test("shows the changes of the Ticket's own title and description, which the kind Title and description keeps alone", async ({
    page,
  }) => {
    // asmith creates SNTL-21 with a title and a description, and bwilson
    // changes its title; bwilson gives SNTL-22 a description (Sentinel
    // docs/features/platform/example-dataset.md, Tickets).
    await signIn(page);
    await page.goto("/tickets/SNTL-21/audit-log?kind=text");

    await expect(
      event(
        page,
        "Bob Wilson changed the title of the Ticket from “Fictional memory corruption reported upstream” to “Fictional heap overflow in fictional-lz4”",
      ),
    ).toBeVisible();
    await expect(
      event(
        page,
        "Alice Smith set the title of the Ticket to “Fictional memory corruption reported upstream”",
      ),
    ).toBeVisible();
    await expect(
      event(
        page,
        "Alice Smith set the description of the Ticket to “Reported on a fictional upstream issue tracker before any CVE was requested.”",
      ),
    ).toBeVisible();
    await expect(events(page)).toHaveCount(3);
    await expectAccessible(page);

    await page.goto("/tickets/SNTL-22/audit-log?kind=text");

    await expect(
      event(
        page,
        "Bob Wilson set the description of the Ticket to “Reported a second time by a fictional partner; tracked in SNTL-21.”",
      ),
    ).toBeVisible();
    await expect(events(page)).toHaveCount(1);
  });

  test("says in the period when a date lacks some of its parts", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/tickets/SNTL-12/audit-log");
    await expect(event(page, "Bob Wilson assigned")).toBeVisible();
    await page.getByRole("button", { name: "Filters" }).click();
    const filters = page.getByRole("dialog", { name: "Filters" });
    const from = filters.getByRole("group", { name: "From" });
    // From shows the day of the first event of the Ticket.
    await expect(from).toHaveText(/^\d{2}\/\d{2}\/\d{4}$/);

    // A click on its year opens its calendar, which Escape closes, with the
    // focus back on the year; the day alone then.
    await from.getByRole("spinbutton").last().click();
    await expect(
      page.getByRole("dialog", { name: /Calendar From/ }),
    ).toBeVisible();
    // Its chosen day, the first day, in the accent fill.
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(from.getByRole("spinbutton").last()).toBeFocused();
    for (let removed = 0; removed < 10; removed += 1) {
      await page.keyboard.press("Backspace");
    }
    await expect(from).toHaveText("dd/mm/yyyy");
    await page.keyboard.type("01");
    await page.keyboard.press("Enter");

    await expect(
      filters.getByText("Enter the day, the month, and the year.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(page).toHaveURL("/tickets/SNTL-12/audit-log");
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-audit-log-period-error.png");
  });

  test("applies a period typed in full and one chosen in a calendar, under the policy of the image", async ({
    page,
  }) => {
    // The events of the dataset keep the times of its load, so the first day
    // of SNTL-12 is the day of the load, today (Sentinel
    // docs/features/platform/example-dataset.md, Aged Tickets).
    await signIn(page);
    await page.goto("/tickets/SNTL-12/audit-log");
    await expect(event(page, "Bob Wilson assigned")).toBeVisible();
    const today = await page.evaluate(() => {
      const now = new Date();
      return [
        String(now.getDate()).padStart(2, "0"),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getFullYear()),
      ];
    });
    const [day = "", month = "", year = ""] = today;
    const date = `${year}-${month}-${day}`;
    await page.getByRole("button", { name: "Filters" }).click();
    const filters = page.getByRole("dialog", { name: "Filters" });
    const to = filters.getByRole("group", { name: "To" });
    // From shows the day of the first event once its read has arrived.
    await expect(filters.getByRole("group", { name: "From" })).toHaveText(
      /^\d{2}\/\d{2}\/\d{4}$/,
    );

    // A click on its day opens the calendar of To on the current month,
    // with the focus on today.
    await to.getByRole("spinbutton").first().click();
    const calendar = page.getByRole("dialog", { name: /Calendar To/ });
    await expect(calendar).toBeVisible();
    await expect(
      calendar.getByRole("button", { name: /^Today, / }),
    ).toBeFocused();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-audit-log-calendar.png");
    await page.keyboard.press("Escape");
    await expect(calendar).toBeHidden();
    await expect(filters).toBeVisible();

    // Each typed part is announced, which empties the region of the
    // announcements under Trusted Types, which allow no policy.
    await expect(to.getByRole("spinbutton").first()).toBeFocused();
    await page.keyboard.type(`${day}${month}${year}`);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`/tickets/SNTL-12/audit-log?to=${date}`);

    for (let removed = 0; removed < 10; removed += 1) {
      await page.keyboard.press("Backspace");
    }
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/tickets/SNTL-12/audit-log");

    // Chosen in the calendar of To: today.
    await to.getByRole("button", { name: "Calendar To" }).click();
    await expect(
      calendar.getByRole("button", { name: /^Today, / }),
    ).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(`/tickets/SNTL-12/audit-log?to=${date}`);
    await expect(calendar).toBeHidden();
    await expect(to).toHaveText(`${day}/${month}/${year}`);
    await expect(
      page.getByRole("button", { name: "Filters 1 applied" }),
    ).toBeVisible();
  });

  test("says when no event matches the search, and when a page lies beyond the last", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/tickets/SNTL-12/audit-log");
    await expect(event(page, "Bob Wilson assigned")).toBeVisible();
    const panel = page.getByRole("tabpanel", { name: "Audit log" });
    const search = page.getByRole("searchbox", { name: "Search events" });

    // A term that no value of the events of SNTL-12 holds.
    await search.fill("fictional-nothing");
    await search.press("Enter");

    await expect(page).toHaveURL(
      "/tickets/SNTL-12/audit-log?search=fictional-nothing",
    );
    await expect(
      // The message of the empty state, not its announcement.
      panel
        .getByRole("paragraph")
        .filter({ hasText: "No events match the search." }),
    ).toBeVisible();
    await expect(events(page)).toHaveCount(0);
    // The one of the empty state alone: the toolbar shows none.
    await expect(
      panel.getByRole("button", { name: "Clear filters" }),
    ).toHaveCount(1);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-audit-log-no-match.png");

    await page.goto("/tickets/SNTL-12/audit-log?page=99");

    await expect(heading(page, "SNTL-12")).toBeVisible();
    await expect(
      // The message of the empty state, not its announcement.
      panel
        .getByRole("paragraph")
        .filter({ hasText: "There are no events on this page." }),
    ).toBeVisible();
    await expect(
      panel.getByRole("link", { name: "Go to the first page" }),
    ).toHaveAttribute("href", "/tickets/SNTL-12/audit-log");
    await expect(
      page.getByRole("navigation", { name: "Pagination" }),
    ).toHaveCount(0);
    await expectScreenshot(page, "ticket-audit-log-beyond-last-page.png");
  });
});

// The panel of the tab References.
function referencesPanel(page: Page) {
  return page.getByRole("tabpanel", { name: "References" });
}

// The table of the references.
function referencesTable(page: Page) {
  return referencesPanel(page).getByRole("grid", { name: "References" });
}

// The links of the references, which name their rows, in their order.
function referenceLinks(page: Page) {
  return referencesTable(page).getByRole("rowheader").getByRole("link");
}

// The row of a reference, by the name of its link: its title, or its address
// without one, followed by the mark of another site.
function referenceRow(page: Page, name: string) {
  return referencesTable(page)
    .getByRole("row")
    .filter({
      has: page.getByRole("link", {
        name: `${name} (another site)`,
        exact: true,
      }),
    });
}

// A button of the tab References, by its whole name.
function referencesButton(page: Page, name: string) {
  return referencesPanel(page).getByRole("button", { name, exact: true });
}

// The announcements of the announcer of the page that hold a text, such as
// that of the outcome of a change of the tab References.
function referencesStatus(page: Page, text: string) {
  return announcement(page, text);
}

// The line of a Ticket without references, not its announcement after a
// change of the filters.
function noReferences(page: Page) {
  return referencesPanel(page)
    .getByRole("paragraph")
    .filter({ hasText: /^No references\.$/ });
}

// The date and time of a cell, such as when a reference was added.
const DATE_TIME_CELL = new RegExp(`^${DATE_TIME}$`);

// Opens the tab References of a Ticket at its path, and waits until the
// Ticket and its references have arrived, which can move the controls of the
// tab (docs/conventions.md, End-to-End Tests).
async function openReferences(page: Page, ticketId: string, search = "") {
  await page.goto(`/tickets/${ticketId}/references${search}`);
  await expect(heading(page, ticketId)).toBeVisible();
  await expect(referencesTable(page).or(noReferences(page))).toBeVisible();
}

// The select of the type in a dialog of a reference, named by the option
// that it shows and its label.
function typeSelect(dialog: Locator) {
  return dialog.getByRole("button", { name: /Type$/ });
}

// Opens the options of the type in a dialog of a reference, and returns
// them.
async function openTypes(page: Page, dialog: Locator) {
  await typeSelect(dialog).click();
  const options = page.getByRole("listbox", { name: "Type" });
  await expect(options).toBeVisible();
  return options;
}

// Chooses the type of a reference in its dialog, once its open options are
// checked (docs/conventions.md, End-to-End Tests).
async function chooseType(page: Page, dialog: Locator, type: string) {
  const options = await openTypes(page, dialog);
  await expectAccessible(page);
  await options.getByRole("option", { name: type, exact: true }).click();
  await expect(typeSelect(dialog)).toHaveText(type);
}

test.describe("the references", () => {
  test("shows the references of a Ticket in the tab References, with Edit and Delete on each manual reference", async ({
    page,
  }) => {
    // SNTL-12 has two manual references by asmith, who holds
    // manage_references through the vulnerability_analyst role (Users;
    // References).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-12");
    await expect(heading(page, "SNTL-12")).toBeVisible();

    await page.getByRole("tab", { name: "References" }).click();

    await expect(page).toHaveURL("/tickets/SNTL-12/references");
    await expect(
      page.getByRole("tab", { name: "References", selected: true }),
    ).toBeVisible();
    // In the order of the API, by type: the advisory, then the issue.
    const links = referenceLinks(page);
    await expect(links).toHaveCount(2);
    await expect(links.nth(0)).toHaveAccessibleName(
      "Fictional advisory (another site)",
    );
    await expect(links.nth(0)).toHaveAttribute(
      "href",
      "https://advisories.example.com/fictional-openssl/2099-0012",
    );
    await expect(links.nth(1)).toHaveAccessibleName(
      "Fictional bug report (another site)",
    );
    await expect(links.nth(1)).toHaveAttribute(
      "href",
      "https://bugzilla.example.com/show_bug.cgi?id=1000012",
    );
    const advisory = referenceRow(page, "Fictional advisory");
    await expect(
      advisory.getByText(
        "https://advisories.example.com/fictional-openssl/2099-0012",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      advisory.getByText("Fixed in fictional-openssl 3.0.99.", { exact: true }),
    ).toBeVisible();
    await expect(referencesTable(page).getByRole("columnheader")).toHaveText([
      "Reference",
      "Type",
      "Source",
      "Added",
      "Actions",
    ]);
    await expect(referencesTable(page).getByRole("gridcell")).toHaveText([
      "Advisory",
      "Manual",
      DATE_TIME_CELL,
      "",
      "Issue",
      "Manual",
      DATE_TIME_CELL,
      "",
    ]);
    for (const name of ["“Fictional advisory”", "“Fictional bug report”"]) {
      await expect(
        referencesButton(page, `Edit reference ${name}`),
      ).toBeVisible();
      await expect(
        referencesButton(page, `Delete reference ${name}`),
      ).toBeVisible();
    }
    await expect(referencesButton(page, "Add reference")).toBeVisible();
    // Away from the tab, which the pointer would mark.
    await page.mouse.move(100, 500);
    await expectScreenshot(page, "ticket-references.png");

    // The tooltip of Edit names the action alone. React Aria shows it on
    // hover after the click on the tab.
    await referencesButton(page, "Edit reference “Fictional advisory”").hover();

    await expect(page.getByRole("tooltip")).toHaveText("Edit");
    await expectAccessible(page);
  });

  test("shows the automatic references of a CVE without Edit and Delete", async ({
    page,
  }) => {
    // The two references of CVE-2099-0001 from its ingestion from NVD,
    // without titles (References).
    await signIn(page, "asmith");

    await openReferences(page, "SNTL-1");

    const links = referenceLinks(page);
    await expect(links).toHaveCount(2);
    await expect(links.nth(0)).toHaveAccessibleName(
      "https://www.example.com/advisories/CVE-2099-0001 (another site)",
    );
    await expect(links.nth(1)).toHaveAccessibleName(
      "https://git.example.com/fictional-lib/commit/0123abc (another site)",
    );
    await expect(referencesTable(page).getByRole("gridcell")).toHaveText([
      "Advisory",
      "NVD",
      DATE_TIME_CELL,
      "",
      "Patch",
      "NVD",
      DATE_TIME_CELL,
      "",
    ]);
    await expect(
      referencesPanel(page).getByRole("button", {
        name: /^(?:Edit|Delete) reference/,
      }),
    ).toHaveCount(0);
    await expect(referencesButton(page, "Add reference")).toBeVisible();
  });

  test("shows a user who does not manage references neither Add reference nor the actions", async ({
    page,
  }) => {
    // hgray, the reader, holds no role (Users).
    await signIn(page, "hgray");

    await openReferences(page, "SNTL-12");

    await expect(referenceLinks(page)).toHaveCount(2);
    await expect(referencesTable(page).getByRole("columnheader")).toHaveText([
      "Reference",
      "Type",
      "Source",
      "Added",
    ]);
    await expect(referencesPanel(page).getByRole("button")).toHaveText([
      "Filters",
    ]);
  });

  test("says when a Ticket has no references", async ({ page }) => {
    // Only CVE-2099-0001, SNTL-10, and SNTL-12 have references (References).
    await signIn(page, "asmith");

    await openReferences(page, "SNTL-2");

    await expect(noReferences(page)).toBeVisible();
    await expect(referencesTable(page)).toHaveCount(0);
    await expectScreenshot(page, "ticket-references-empty.png");
  });

  test("filters the references by type and by source, from Filters and from the URL", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await openReferences(page, "SNTL-12");

    await referencesButton(page, "Filters").click();

    const filters = page.getByRole("dialog", { name: "Filters" });
    const types = filters.getByRole("group", { name: "Type" });
    const checkboxes = types.getByRole("checkbox");
    await expect(checkboxes).toHaveCount(5);
    for (const [index, type] of [
      "Advisory",
      "Patch",
      "Issue",
      "Article",
      "Uncategorized",
    ].entries()) {
      await expect(checkboxes.nth(index)).toHaveAccessibleName(type);
    }
    await expect(filters.getByRole("button", { name: /Source$/ })).toHaveText(
      "Any source",
    );
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-references-filters.png");

    await types.getByText("Issue", { exact: true }).click();

    await expect(page).toHaveURL("/tickets/SNTL-12/references?type=issue");
    await expect(filters).toBeVisible();
    await expect(
      announcer(page).getByText("1 reference", { exact: true }),
    ).toHaveCount(1);
    // The sources of the references of SNTL-12, all manual.
    await filters.getByRole("button", { name: /Source$/ }).click();
    const sourceOptions = page.getByRole("listbox", { name: "Source" });
    await expect(sourceOptions.getByRole("option")).toHaveText([
      "Any source",
      "Manual",
    ]);
    await expectAccessible(page);
    await sourceOptions.getByRole("option", { name: "Manual" }).click();
    await expect(page).toHaveURL(
      "/tickets/SNTL-12/references?type=issue&source=manual",
    );
    await page.keyboard.press("Escape");
    await expect(filters).toHaveCount(0);
    await expect(referencesButton(page, "Filters 2 applied")).toBeVisible();
    await expect(referenceLinks(page)).toHaveCount(1);
    await expect(referenceLinks(page)).toHaveAccessibleName(
      "Fictional bug report (another site)",
    );

    // From the URL, a type that no reference of SNTL-12 has.
    await openReferences(page, "SNTL-12", "?type=patch&source=manual");

    await expect(
      referencesPanel(page).getByText("No references match the filters.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(referenceLinks(page)).toHaveCount(0);
    // The one of the empty state alone: the line above the table shows none.
    const clear = referencesButton(page, "Clear filters");
    await expect(clear).toHaveCount(1);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-references-no-match.png");

    await clear.click();

    await expect(page).toHaveURL("/tickets/SNTL-12/references");
    await expect(referenceLinks(page)).toHaveCount(2);
    await expect(heading(page, "SNTL-12")).toBeFocused();
  });

  test("checks the address of Add reference, says that the Ticket already has it, and asks before discarding it", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await openReferences(page, "SNTL-12");
    const add = referencesButton(page, "Add reference");

    await add.click();

    const dialog = page.getByRole("dialog", { name: "Add reference" });
    const address = dialog.getByRole("textbox", {
      name: "Address",
      exact: true,
    });
    await expect(address).toBeFocused();
    await expect(
      dialog.getByRole("textbox", { name: "Title (optional)" }),
    ).toHaveValue("");
    await expect(typeSelect(dialog)).toHaveText("Detect from the address");
    await expect(
      dialog.getByRole("textbox", { name: "Description (optional)" }),
    ).toHaveValue("");
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-references-add.png");

    // The types, after Detect from the address, chosen at first; Escape
    // closes them alone.
    const types = await openTypes(page, dialog);
    await expect(types.getByRole("option")).toHaveText([
      "Detect from the address",
      "Advisory",
      "Patch",
      "Issue",
      "Article",
      "Uncategorized",
    ]);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-references-add-types.png");
    await page.keyboard.press("Escape");
    await expect(types).toHaveCount(0);
    await expect(typeSelect(dialog)).toBeFocused();

    // Without an address, from the keyboard, which sends nothing.
    await address.press("Enter");

    await expectAnnouncedFieldError(
      page,
      address,
      "Address",
      "Enter the address.",
    );
    await expectAccessible(page);

    // The address of “Fictional advisory” of SNTL-12 with http, which
    // Sentinel normalizes to https, and refuses with 409 RESOURCE_CONFLICT,
    // so that nothing changes (Sentinel
    // docs/features/tickets/ticket-references.md, URL Normalization; Add
    // Reference).
    await address.fill(
      "http://advisories.example.com/fictional-openssl/2099-0012",
    );
    await address.press("Enter");

    await expectAnnouncedFieldError(
      page,
      address,
      "Address",
      "This Ticket already has a reference with this address.",
    );
    await expect(address).toHaveValue(
      "http://advisories.example.com/fictional-openssl/2099-0012",
    );
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-references-add-conflict.png");

    await dialog.getByRole("button", { name: "Cancel" }).click();

    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(discard).toContainText(
      "The reference that you entered isn't added.",
    );
    await expect(
      discard.getByRole("button", { name: "Keep editing" }),
    ).toBeFocused();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-references-discard.png");
    await discard.getByRole("button", { name: "Discard" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(add).toBeFocused();
    await expect(referenceLinks(page)).toHaveCount(2);
  });

  test("asks before Back and Forward discard the input of Add reference, keeping the dialog, the input, and the URL on Keep editing, and leaves the question to the browser's own prompt before a reload", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-12");
    await expectOverviewShown(page);
    // Overview, References, and Audit log in the browser history, then back
    // to References, with an entry on each side.
    await page.getByRole("tab", { name: "References" }).click();
    await expect(referencesTable(page)).toBeVisible();
    await page.getByRole("tab", { name: "Audit log" }).click();
    await expect(page).toHaveURL("/tickets/SNTL-12/audit-log");
    await page.evaluate(() => {
      history.back();
    });
    await expect(page).toHaveURL("/tickets/SNTL-12/references");
    await referencesButton(page, "Add reference").click();
    const dialog = page.getByRole("dialog", { name: "Add reference" });
    const address = dialog.getByRole("textbox", {
      name: "Address",
      exact: true,
    });
    await address.fill("https://advisories.example.com/fictional-zlib/2099-1");
    const discard = page.getByRole("dialog", { name: "Discard changes?" });

    for (const step of ["back", "forward"] as const) {
      await page.evaluate((direction) => {
        history[direction]();
      }, step);

      await expect(discard).toContainText(
        "The reference that you entered isn't added.",
      );
      await expect(
        discard.getByRole("button", { name: "Keep editing" }),
      ).toBeFocused();
      await expectAccessible(page);
      await discard.getByRole("button", { name: "Keep editing" }).click();
      await expect(discard).toHaveCount(0);
      await expect(page).toHaveURL("/tickets/SNTL-12/references");
      await expect(address).toHaveValue(
        "https://advisories.example.com/fictional-zlib/2099-1",
      );
    }

    // The browser's own prompt, which keeps the page when the user stays.
    const prompts: string[] = [];
    page.once("dialog", (prompt) => {
      prompts.push(prompt.type());
      void prompt.dismiss();
    });
    await page.evaluate(() => {
      location.reload();
    });
    await expect.poll(() => prompts).toEqual(["beforeunload"]);
    await expect(address).toHaveValue(
      "https://advisories.example.com/fictional-zlib/2099-1",
    );

    await page.evaluate(() => {
      history.back();
    });
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect(page).toHaveURL("/tickets/SNTL-12");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("tabpanel", { name: "Overview" }),
    ).toBeVisible();
  });

  test("reloads without a prompt while Add reference holds no input", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await openReferences(page, "SNTL-12");
    const prompts: string[] = [];
    page.on("dialog", (prompt) => {
      prompts.push(prompt.type());
      void prompt.dismiss();
    });
    await referencesButton(page, "Add reference").click();
    await expect(
      page.getByRole("dialog", { name: "Add reference" }),
    ).toBeVisible();
    await expectAccessible(page);

    await page.reload();

    await expect(referencesTable(page)).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(prompts).toEqual([]);
  });

  test("opens Edit reference with the values of a reference, and the confirmation of Delete, each closed without a change", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await openReferences(page, "SNTL-12");
    const edit = referencesButton(page, "Edit reference “Fictional advisory”");

    await edit.click();

    const dialog = page.getByRole("dialog", { name: "Edit reference" });
    const address = dialog.getByRole("textbox", {
      name: "Address",
      exact: true,
    });
    await expect(address).toBeFocused();
    await expect(address).toHaveValue(
      "https://advisories.example.com/fictional-openssl/2099-0012",
    );
    await expect(
      dialog.getByRole("textbox", { name: "Title (optional)" }),
    ).toHaveValue("Fictional advisory");
    await expect(typeSelect(dialog)).toHaveText("Advisory");
    await expect(
      dialog.getByRole("textbox", { name: "Description (optional)" }),
    ).toHaveValue("Fixed in fictional-openssl 3.0.99.");
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-references-edit.png");

    // Without a change, Cancel closes it without asking.
    await dialog.getByRole("button", { name: "Cancel" }).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(edit).toBeFocused();

    const remove = referencesButton(
      page,
      "Delete reference “Fictional bug report”",
    );
    await remove.click();

    const confirmation = page.getByRole("dialog", {
      name: "Delete reference “Fictional bug report”?",
    });
    await expect(confirmation).toContainText(
      "The reference is removed from this Ticket. This can't be undone.",
    );
    await expect(
      confirmation.getByRole("button", { name: "Delete reference" }),
    ).toBeVisible();
    await expect(
      confirmation.getByRole("button", { name: "Cancel" }),
    ).toBeFocused();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-references-delete.png");

    await confirmation.getByRole("button", { name: "Cancel" }).click();

    await expect(confirmation).toHaveCount(0);
    await expect(remove).toBeFocused();
    await expect(referenceLinks(page)).toHaveCount(2);
  });

  test(
    "adds a reference that the filters hide, with its outcome in the message area, then edits it and deletes it, after which the focus moves to the screen's heading",
    { tag: "@changes-data" },
    async ({ page }) => {
      // SNTL-17, Ignored, has no reference, and no other test of this
      // project opens it, so its references, its audit log, and its
      // participants are this test's own (Tickets; References). A change of
      // a reference is valid in every status (Sentinel
      // docs/features/tickets/ticket-references.md, Manual-Zone Exception).
      // The tab opens with the filter of the advisories.
      await signIn(page, "asmith");
      await openReferences(page, "SNTL-17", "?type=advisory");
      await expect(noReferences(page)).toBeVisible();
      const add = referencesButton(page, "Add reference");

      // With the type detected from the address, which only Sentinel
      // decides.
      await add.click();
      const dialog = page.getByRole("dialog", { name: "Add reference" });
      await dialog
        .getByRole("textbox", { name: "Address", exact: true })
        .fill("http://advisories.example.com/CVE-2099-0017");
      await dialog
        .getByRole("textbox", { name: "Title (optional)" })
        .fill("Fictional advisory draft");
      await expect(typeSelect(dialog)).toHaveText("Detect from the address");
      await dialog.getByRole("button", { name: "Add reference" }).click();

      // Sentinel detects no type from an address of example.com, so the
      // reference is uncategorized, the filter hides it, and its outcome
      // shows in the message area instead of the tab (Sentinel
      // docs/features/tickets/ticket-references.md, URL Pattern Mapping;
      // docs/screens/ticket.md, Actions).
      await expect(dialog).toHaveCount(0);
      const added = "Reference “Fictional advisory draft” added.";
      const message = page.getByRole("main").getByText(added, { exact: true });
      await expect(message).toHaveCount(1);
      await expect(message).toBeVisible();
      await expect(
        announcer(page).getByText(added, { exact: true }),
      ).toHaveCount(1);
      await expect(referencesPanel(page).getByText(added)).toHaveCount(0);
      await expect(
        referencesPanel(page).getByText("No references match the filters.", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(add).toBeFocused();

      // Clear filters of the popover of the filters removes them, and leaves
      // the popover open.
      await referencesButton(page, "Filters 1 applied").click();
      const popover = page.getByRole("dialog", { name: "Filters" });
      await popover.getByRole("button", { name: "Clear filters" }).click();

      await expect(page).toHaveURL("/tickets/SNTL-17/references");
      await expect(
        popover.getByRole("button", { name: "Clear filters" }),
      ).toBeDisabled();
      await expect(referencesButton(page, "Filters")).toBeVisible();
      await expectAccessible(page);
      await page.keyboard.press("Escape");
      await expect(popover).toHaveCount(0);
      // Sentinel normalizes the address, http to https (Sentinel
      // docs/features/tickets/ticket-references.md, URL Normalization).
      const draft = referenceRow(page, "Fictional advisory draft");
      await expect(draft.getByRole("link")).toHaveAttribute(
        "href",
        "https://advisories.example.com/CVE-2099-0017",
      );
      await expect(
        draft.getByText("https://advisories.example.com/CVE-2099-0017", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(draft.getByRole("gridcell")).toHaveText([
        "Uncategorized",
        "Manual",
        DATE_TIME_CELL,
        "",
      ]);

      await referencesButton(
        page,
        "Edit reference “Fictional advisory draft”",
      ).click();
      const edit = page.getByRole("dialog", { name: "Edit reference" });
      const title = edit.getByRole("textbox", { name: "Title (optional)" });
      await expect(title).toHaveValue("Fictional advisory draft");
      await title.fill("Fictional advisory");
      await chooseType(page, edit, "Advisory");
      await edit.getByRole("button", { name: "Save" }).click();

      await expect(edit).toHaveCount(0);
      const advisory = referenceRow(page, "Fictional advisory");
      await expect(advisory.getByRole("gridcell")).toHaveText([
        "Advisory",
        "Manual",
        DATE_TIME_CELL,
        "",
      ]);
      await expect(draft).toHaveCount(0);
      await expect(
        referencesStatus(page, "Reference “Fictional advisory” changed."),
      ).toHaveCount(1);
      // Back on Edit, which names the reference by its new title.
      const editAdvisory = referencesButton(
        page,
        "Edit reference “Fictional advisory”",
      );
      await expect(editAdvisory).toBeFocused();

      await referencesButton(
        page,
        "Delete reference “Fictional advisory”",
      ).click();
      const confirmation = page.getByRole("dialog", {
        name: "Delete reference “Fictional advisory”?",
      });
      await confirmation
        .getByRole("button", { name: "Delete reference" })
        .click();

      await expect(confirmation).toHaveCount(0);
      await expect(advisory).toHaveCount(0);
      await expect(noReferences(page)).toBeVisible();
      await expect(
        referencesStatus(page, "Reference “Fictional advisory” deleted."),
      ).toHaveCount(1);
      // The table leaves with its last row, so the focus moves to the
      // screen's heading (docs/screens/ticket.md, Actions).
      await expect(heading(page, "SNTL-17")).toBeFocused();
    },
  );
});

// The panel of the tab Affected versions.
function affectedPanel(page: Page) {
  return page.getByRole("tabpanel", { name: "Affected versions" });
}

// The names of the packages of the tab Affected versions, its level-two
// headings.
function affectedPackages(page: Page) {
  return affectedPanel(page).getByRole("heading", { level: 2 });
}

// The lines of the versions of the block of a source, by the rank of its
// term in the tab.
function sourceLines(page: Page, rank: number) {
  return affectedPanel(page)
    .getByRole("definition")
    .nth(rank)
    .getByRole("listitem");
}

// Opens the tab Affected versions of a Ticket at its path, and waits until
// the Ticket and what the tab shows in place of its entries have arrived.
async function openAffectedVersions(
  page: Page,
  ticketId: string,
  text: string,
) {
  await page.goto(`/tickets/${ticketId}/affected-versions`);
  await expect(heading(page, ticketId)).toBeVisible();
  await expect(affectedPanel(page).getByText(text).first()).toBeVisible();
}

test.describe("the affected versions", () => {
  test("shows the affected versions of the CVE of a Ticket by package, each source with its versions and their status, in the tab Affected versions", async ({
    page,
  }) => {
    // The four scopes of CVE-2099-0009, the CVE of SNTL-9, which together
    // give every field of an entry a value (CVEs, Affected Versions).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-9");
    await expect(heading(page, "SNTL-9")).toBeVisible();

    await page.getByRole("tab", { name: "Affected versions" }).click();

    await expect(page).toHaveURL("/tickets/SNTL-9/affected-versions");
    await expect(
      page.getByRole("tab", { name: "Affected versions", selected: true }),
    ).toBeVisible();
    await expect(affectedPackages(page)).toHaveText([
      "fictional_tar",
      "fictional-tar",
      /^https:\/\/git\.example\.com\/fictional-tar/,
    ]);
    await expect(
      affectedPanel(page).getByRole("link", {
        name: "https://git.example.com/fictional-tar (another site)",
      }),
    ).toHaveAttribute("href", "https://git.example.com/fictional-tar");
    // Within fictional-tar, the CNA first, then GHSA and OSV.
    await expect(affectedPanel(page).getByRole("term")).toHaveText([
      "CISA-ADP",
      "CNA",
      "GHSA",
      "OSV",
      "OSV",
    ]);
    await expect(sourceLines(page, 0)).toHaveText([
      /^From 1\.0 through 1\.4\.2\s*Affected$/,
      /^2\.0\.0-rc1\s*Unknown$/,
      /^Other versions\s*Unknown$/,
    ]);
    await expect(sourceLines(page, 1)).toHaveText([
      /^From 1\.0 before 1\.5\s*Affected$/,
      /^1\.5\s*Unaffected$/,
      /^Other versions\s*Unaffected$/,
    ]);
    await expect(sourceLines(page, 2)).toHaveText(["From 1.0.0 before 1.5.0"]);
    await expect(sourceLines(page, 3)).toHaveText(["From 1.0.0 before 1.5.0"]);
    await expect(sourceLines(page, 4)).toHaveText([
      "From 1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d before 9f8e7d6c5b4a39281706f5e4d3c2b1a09f8e7d6c",
    ]);
    // Away from the tab, which the pointer would mark.
    await page.mouse.move(100, 500);
    await expectScreenshot(page, "ticket-affected-versions.png");
  });

  test("opens the details of a source, which the entries of a package share", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await openAffectedVersions(page, "SNTL-9", "From 1.0 before 1.5");
    const name = affectedPanel(page).getByRole("button", {
      name: "CNA for fictional-tar",
      exact: true,
    });

    await name.click();

    const dialog = page.getByRole("dialog", { name: "CNA", exact: true });
    await expect(dialog).toBeFocused();
    await expect(dialog.getByRole("term")).toHaveText([
      "Vendor",
      "Repository",
      "Collection URL",
      "CPE",
      "Version type",
      "Program files",
    ]);
    await expect(dialog.getByRole("definition")).toHaveText([
      "Example",
      /^https:\/\/git\.example\.com\/fictional-tar/,
      /^https:\/\/packages\.example\.com\//,
      "cpe:2.3:a:example:fictional-tar:*:*:*:*:*:*:*:*",
      "semver",
      "src/extract.c, src/names.c",
    ]);
    await expect(
      dialog.getByRole("link", {
        name: "https://packages.example.com/ (another site)",
      }),
    ).toHaveAttribute("href", "https://packages.example.com/");
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-affected-versions-details.png");

    await page.keyboard.press("Escape");

    await expect(dialog).toHaveCount(0);
    await expect(name).toBeFocused();
  });

  test("searches the entries, also in the details of their sources, and says when none matches", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await openAffectedVersions(page, "SNTL-9", "From 1.0 before 1.5");
    const search = affectedPanel(page).getByRole("searchbox", {
      name: "Search entries",
    });

    await search.fill("npm");
    await search.press("Enter");

    await expect(page).toHaveURL(
      "/tickets/SNTL-9/affected-versions?search=npm",
    );
    await expect(affectedPackages(page)).toHaveText(["fictional-tar"]);
    await expect(affectedPanel(page).getByRole("term")).toHaveText([
      "GHSA",
      "OSV",
    ]);

    await search.fill("fictional-zlib");
    await search.press("Enter");

    await expect(
      affectedPanel(page).getByText("No entries match the search.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      announcer(page).getByText("No entries match the search.", {
        exact: true,
      }),
    ).toHaveCount(1);
    await expect(affectedPackages(page)).toHaveCount(0);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-affected-versions-no-match.png");
    // The one of the empty state alone: the toolbar shows none.
    const clear = affectedPanel(page).getByRole("button", {
      name: "Clear filters",
    });
    await expect(clear).toHaveCount(1);

    await clear.click();

    await expect(page).toHaveURL("/tickets/SNTL-9/affected-versions");
    await expect(affectedPackages(page)).toHaveCount(3);
  });

  test("stays usable with the keyboard and at 320 CSS pixels with the largest CVE", async ({
    page,
  }) => {
    // The generated cna scope of 500 entries of CVE-2099-0013, the CVE of
    // SNTL-13 (CVEs, Affected Versions).
    await page.setViewportSize({ width: 320, height: 640 });
    await signIn(page, "asmith");
    await openAffectedVersions(page, "SNTL-13", "2.0.0");

    await expect(sourceLines(page, 0)).toHaveCount(500);
    expect(await scrollsHorizontally(page)).toBe(false);
    await page.getByRole("tab", { name: "Affected versions" }).focus();

    await page.keyboard.press("Tab");
    await expect(
      affectedPanel(page).getByRole("searchbox", { name: "Search entries" }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    const name = affectedPanel(page).getByRole("button", {
      name: "CNA for fictional-httpd",
      exact: true,
    });
    await expect(name).toBeFocused();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "CNA", exact: true });
    await expect(dialog).toBeFocused();
    await expect(dialog.getByRole("definition")).toHaveText([
      "Example",
      "semver",
    ]);
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(name).toBeFocused();
    await page.keyboard.press("End");

    await expect(
      affectedPanel(page).getByText("2.4.99", { exact: true }),
    ).toBeInViewport();
    expect(await scrollsHorizontally(page)).toBe(false);
  });

  test("says when a Ticket has no CVE, and when Sentinel has no version data for its CVE", async ({
    page,
  }) => {
    // SNTL-21 has no CVE, and CVE-2099-0012 of SNTL-12 has no affected
    // versions (Tickets; CVEs).
    await signIn(page, "asmith");

    await openAffectedVersions(page, "SNTL-21", "This Ticket has no CVE.");

    await expect(
      affectedPanel(page).getByRole("searchbox", { name: "Search entries" }),
    ).toHaveCount(0);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-affected-versions-without-cve.png");

    await openAffectedVersions(
      page,
      "SNTL-12",
      "Sentinel has no version data for this CVE.",
    );

    await expect(affectedPackages(page)).toHaveCount(0);
    await expectScreenshot(page, "ticket-affected-versions-empty.png");
  });
});

// Actions, the menu at the end of the heading row, named after the Ticket.
function actionsButton(page: Page, ticketId: string) {
  return page.getByRole("button", {
    name: `Actions of ${ticketId}`,
    exact: true,
  });
}

// The menu of Actions, which takes the name of its button.
function actionsMenu(page: Page, ticketId: string) {
  return page.getByRole("menu", {
    name: `Actions of ${ticketId}`,
    exact: true,
  });
}

// Opens the menu of Actions with a click, and returns it once it shows. The
// heading row arrives with the Ticket, so the test calls this once the
// Ticket has arrived.
async function openActions(page: Page, ticketId: string) {
  await actionsButton(page, ticketId).click();
  const menu = actionsMenu(page, ticketId);
  await expect(menu).toBeVisible();
  return menu;
}

// Presses an element with the pointer where it shows, as a user does, once
// it has arrived. Playwright's click first scrolls the element into view,
// below what stays at the top of the window, which for an item of the menu
// of Actions, whose menu opens from the compact heading and so starts in the
// space that the window keeps for the compact heading, moves the page, as a
// press of a user does not. Actions itself, which the window takes as in view
// in the compact heading (src/components/detail-screen.tsx), takes
// Playwright's click.
async function pressWhereShown(page: Page, element: Locator) {
  await expect(element).toBeVisible();
  const box = await element.boundingBox();
  if (box === null) {
    throw new Error("the element is not shown");
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

// The announcer of the page, the one status region through which the UI
// announces what appears outside an open overlay, also while one is open,
// and the errors of a submission, also inside an overlay
// (src/components/announcer.tsx).
function announcer(page: Page) {
  return page.getByRole("status", { name: "Announcements", exact: true });
}

// The announcements of the announcer of the page that hold a text, such as
// that of the outcome of a change of the status.
function announcement(page: Page, text: string | RegExp) {
  return announcer(page).getByText(text);
}

// Checks the error that a submission from a field shows at it while the
// field keeps the focus: the field ends its description with the error, and
// the announcer of the page announces it after the label of the field
// (docs/behaviors.md, Accessibility, Announcements).
async function expectAnnouncedFieldError(
  page: Page,
  field: Locator,
  label: string,
  text: string,
) {
  const escaped = text.replaceAll(/[.*+?^$()|[\]\\{}]/g, String.raw`\$&`);
  await expect(field).toHaveAccessibleDescription(new RegExp(`${escaped}$`));
  await expect(field).toBeFocused();
  await expect(announcement(page, `${label}: ${text}`)).toBeAttached();
}

// The dialog of Ignore…, by the Ticket that it ignores.
function ignoreDialog(page: Page, ticketId: string) {
  return page.getByRole("dialog", { name: `Ignore ${ticketId}`, exact: true });
}

// The reasons of the dialog of Ignore…, the radio buttons of Reason, in
// their order.
function reasons(dialog: Locator) {
  return dialog
    .getByRole("radiogroup", { name: "Reason", exact: true })
    .getByRole("radio");
}

// A reason of the dialog of Ignore…, by its name.
function reason(dialog: Locator, name: string) {
  return dialog
    .getByRole("radiogroup", { name: "Reason", exact: true })
    .getByRole("radio", { name, exact: true });
}

// Chooses a reason of the dialog of Ignore… by its label, which a user
// presses: its radio button is visually hidden beneath it.
async function chooseReason(dialog: Locator, name: string) {
  await dialog.getByText(name, { exact: true }).click();
  await expect(reason(dialog, name)).toBeChecked();
}

// Expects the dialog of Ignore… to offer the reasons of the names, in this
// order, none chosen.
async function expectReasons(dialog: Locator, names: readonly string[]) {
  const offered = reasons(dialog);
  await expect(offered).toHaveCount(names.length);
  for (const [index, name] of names.entries()) {
    await expect(offered.nth(index)).toHaveAccessibleName(name);
    await expect(offered.nth(index)).not.toBeChecked();
  }
}

// The dialog of Mark as duplicate…, by the Ticket that it marks.
function markDialog(page: Page, ticketId: string) {
  return page.getByRole("dialog", {
    name: `Mark ${ticketId} as a duplicate`,
    exact: true,
  });
}

// The field Original of the dialog of Mark as duplicate….
function originalField(dialog: Locator) {
  return dialog.getByRole("combobox", { name: "Original", exact: true });
}

// The Tickets that the field Original lists, in their order.
function originalOptions(page: Page) {
  return page.getByRole("listbox", { name: "Original" }).getByRole("option");
}

// The option of a Ticket in the field Original, which starts with its
// identifier.
function originalOption(page: Page, ticketId: string) {
  return originalOptions(page).filter({
    hasText: new RegExp(String.raw`^${ticketId}(?!\d)`),
  });
}

// Sends a change to the API as the UI sends one: by the page, from the UI's
// origin, with the session cookie of the signed-in user, which the
// cross-origin request protection accepts (Sentinel
// docs/features/identity/authentication.md, Cross-Origin Request
// Protection). Returns the status and the body of the response. The screen
// learns nothing of it: its query client does not see the request.
async function sendFromPage(
  page: Page,
  path: string,
  body?: Record<string, unknown>,
): Promise<{ status: number; body: unknown }> {
  return page.evaluate(
    async ({ path: target, body: sent }) => {
      const response = await fetch(target, {
        method: "POST",
        ...(sent === undefined
          ? {}
          : {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(sent),
            }),
      });
      const text = await response.text();
      const parsed: unknown = text === "" ? null : JSON.parse(text);
      return { status: response.status, body: parsed };
    },
    { path, body },
  );
}

// Creates a Ticket without a text of its own through Create Ticket, as the
// signed-in user of the page, without a CVE, or with the CVE of the CVE ID
// given, and returns its identifier, by which the test finds it. An analyst
// who creates it becomes its assignee, and it starts in Analysis; without
// packages, it stays there (Sentinel docs/features/tickets/tickets.md,
// Manual Creation; Gate: Analysis → Analyzed).
async function createTicket(page: Page, cveId?: string): Promise<string> {
  const { status, body } = await sendFromPage(
    page,
    "/api/v1/tickets",
    cveId === undefined ? {} : { cve_id: cveId },
  );
  expect(status, "the status of Create Ticket").toBe(201);
  const ticketId =
    isObject(body) && isObject(body.data) ? body.data.ticket_id : undefined;
  if (typeof ticketId !== "string") {
    throw new Error("Create Ticket returned no identifier");
  }
  return ticketId;
}

// Ignores a Ticket through Ignore Ticket, as the signed-in user of the page,
// with the reason other (Sentinel docs/features/tickets/tickets.md, Ignore
// Ticket).
async function ignoreTicket(page: Page, ticketId: string) {
  const { status } = await sendFromPage(
    page,
    `/api/v1/tickets/${ticketId}/ignore`,
    { reason: "other" },
  );
  expect(status, "the status of Ignore Ticket").toBe(200);
}

// The message area, named Messages, which floats over the content at the
// bottom of the window (docs/design-system.md, Main Content).
function messageArea(page: Page) {
  return page.getByRole("region", { name: "Messages", exact: true });
}

// A box in the window, as Playwright measures the box of an element.
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Whether two boxes share an area, as an element under the message area
// shares the area's box.
function overlaps(a: Box, b: Box): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

// The element that has the focus, by its name or its text, with its box in
// the window, or null while no element has it.
function focusedElement(
  page: Page,
): Promise<{ name: string; box: Box } | null> {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (element === null || element === document.body) {
      return null;
    }
    const { x, y, width, height } = element.getBoundingClientRect();
    return {
      name: element.getAttribute("aria-label") ?? element.textContent ?? "",
      box: { x, y, width, height },
    };
  });
}

test.describe("the actions of a Ticket", () => {
  test("offers an analyst Actions at the end of the heading row on every tab, whose menu opens with a click and with the keyboard and closes with Escape", async ({
    page,
  }) => {
    // asmith holds triage_ticket and manage_confidentiality, and SNTL-12 is
    // Analyzed and not confidential (Users; Tickets; Sentinel
    // docs/features/identity/rbac.md, Predefined Roles): Mark as
    // duplicate…, then, below a line, Override priority…, then, below a
    // line, Rerun convergence, then, below a line, Make confidential….
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-12");
    await expectOverviewShown(page);
    const actions = actionsButton(page, "SNTL-12");
    await expect(actions).toHaveText("Actions");

    // At the end of the row, on the line of the heading, after the main
    // values, and at the end of the line of the tabs below it.
    const actionsBox = await actions.boundingBox();
    const headingBox = await heading(page, "SNTL-12").boundingBox();
    const deadlineBox = await (
      await headingValue(page, "Deadline")
    ).boundingBox();
    const tabsBox = await page
      .getByRole("tablist", { name: "Ticket" })
      .boundingBox();
    if (
      actionsBox === null ||
      headingBox === null ||
      deadlineBox === null ||
      tabsBox === null
    ) {
      throw new Error("the heading row is not shown");
    }
    const middle = actionsBox.y + actionsBox.height / 2;
    expect(middle).toBeGreaterThan(headingBox.y);
    expect(middle).toBeLessThan(headingBox.y + headingBox.height);
    expect(actionsBox.x).toBeGreaterThan(deadlineBox.x + deadlineBox.width);
    expect(
      Math.abs(actionsBox.x + actionsBox.width - (tabsBox.x + tabsBox.width)),
    ).toBeLessThanOrEqual(1);

    await actions.click();

    const menu = actionsMenu(page, "SNTL-12");
    await expect(menu.getByRole("menuitem")).toHaveText([
      "Mark as duplicate…",
      "Override priority…",
      "Rerun convergence",
      "Make confidential…",
    ]);
    await expect(menu.getByRole("separator")).toHaveCount(3);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-actions.png");

    await page.keyboard.press("Escape");

    await expect(menu).toHaveCount(0);
    await expect(actions).toBeFocused();

    // From the keyboard, the menu opens on its first item, and the arrow
    // keys pass over the lines.
    await page.keyboard.press("Enter");

    await expect(
      menu.getByRole("menuitem", { name: "Mark as duplicate…" }),
    ).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(
      menu.getByRole("menuitem", { name: "Override priority…" }),
    ).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(
      menu.getByRole("menuitem", { name: "Rerun convergence" }),
    ).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(
      menu.getByRole("menuitem", { name: "Make confidential…" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(actions).toBeFocused();

    // On the other tabs too.
    await page.getByRole("tab", { name: "References" }).click();
    await expect(page).toHaveURL("/tickets/SNTL-12/references");
    await expect(actions).toBeVisible();
    await page.getByRole("tab", { name: "Audit log" }).click();
    await expect(page).toHaveURL("/tickets/SNTL-12/audit-log");
    await expect(actions).toBeVisible();
  });

  test("offers in Actions only the actions that the status of the Ticket allows: Reopen on an Ignored Ticket, and Revert duplicate on a Duplicated one", async ({
    page,
  }) => {
    // SNTL-17 is Ignored, and SNTL-22 a duplicate of SNTL-21 (Tickets),
    // which Sentinel neither ignores, marks as a duplicate, nor reruns
    // (Sentinel docs/features/tickets/tickets.md, Status Transitions; Rerun
    // Ticket Convergence). Make confidential… follows, below a line, in
    // every status (Sentinel docs/features/tickets/tickets.md, Set
    // Confidentiality). Each menu closes without a change.
    await signIn(page, "asmith");
    for (const [ticketId, offered] of [
      ["SNTL-17", "Reopen"],
      ["SNTL-22", "Revert duplicate"],
    ] as const) {
      await page.goto(`/tickets/${ticketId}`);
      await expect(heading(page, ticketId)).toBeVisible();

      const menu = await openActions(page, ticketId);

      await expect(menu.getByRole("menuitem")).toHaveText([
        offered,
        "Make confidential…",
      ]);
      await expect(menu.getByRole("separator")).toHaveCount(1);
      await expectAccessible(page);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(actionsButton(page, ticketId)).toBeFocused();
    }
  });

  test("offers on a New Ticket Ignore… first, on which the keyboard opens the menu and from which it opens a dialog, then Ignore as not shipped by SUSE and Mark as duplicate…, without Rerun convergence; the dialog offers no CVE rejected while the CVE is published", async ({
    page,
  }) => {
    // SNTL-1 is New, and its CVE-2099-0001 published (Tickets; CVEs), on
    // which Sentinel refuses a rerun and the reason cve_rejected (Sentinel
    // docs/features/tickets/tickets.md, Rerun Ticket Convergence; Ignore
    // Ticket). The menu and the dialog close without a change.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-1");
    await expectOverviewShown(page);
    const actions = actionsButton(page, "SNTL-1");

    const menu = await openActions(page, "SNTL-1");

    await expect(menu.getByRole("menuitem")).toHaveText([
      "Ignore…",
      "Ignore as not shipped by SUSE",
      "Mark as duplicate…",
      "Override priority…",
      "Make confidential…",
    ]);
    await expect(menu.getByRole("separator")).toHaveCount(2);
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(actions).toBeFocused();

    // From the keyboard, the menu opens on Ignore…, whose Enter opens its
    // dialog rather than ignoring the Ticket at once.
    await page.keyboard.press("Enter");

    const ignore = menu.getByRole("menuitem", { name: "Ignore…", exact: true });
    await expect(ignore).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(
      menu.getByRole("menuitem", {
        name: "Ignore as not shipped by SUSE",
        exact: true,
      }),
    ).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(ignore).toBeFocused();

    await page.keyboard.press("Enter");

    const dialog = ignoreDialog(page, "SNTL-1");
    await expect(menu).toHaveCount(0);
    await expectReasons(dialog, ["Not shipped", "Other"]);
    await expect(reason(dialog, "Not shipped")).toBeFocused();
    await expect(reason(dialog, "Other")).toHaveAccessibleDescription(
      "Another reason. SNTL-1 stays ignored until someone reopens it.",
    );
    await expectAccessible(page);

    // Without a reason chosen, Escape closes the dialog at once.
    await page.keyboard.press("Escape");

    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole("dialog", { name: "Discard changes?" }),
    ).toHaveCount(0);
    await expect(actions).toBeFocused();
    await expect(await headingValue(page, "Status")).toHaveText("New");
  });

  test("offers a user who holds manage_fetchers alone only Rerun convergence, also on a Ticket in Analysis, and no Actions on a Ticket whose status allows no rerun", async ({
    page,
  }) => {
    // jdoe, the administrator, holds manage_fetchers without triage_ticket
    // (Users; Sentinel docs/features/identity/rbac.md, Predefined Roles).
    // SNTL-12 is Analyzed, and SNTL-21 in Analysis, from which an analyst
    // ignores it (Tickets).
    await signIn(page);
    for (const ticketId of ["SNTL-12", "SNTL-21"]) {
      await page.goto(`/tickets/${ticketId}`);
      await expect(heading(page, ticketId)).toBeVisible();

      const menu = await openActions(page, ticketId);

      await expect(menu.getByRole("menuitem")).toHaveText([
        "Rerun convergence",
      ]);
      await expect(menu.getByRole("separator")).toHaveCount(0);
      await expectAccessible(page);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
    }

    // SNTL-1 is New and SNTL-17 Ignored (Tickets): the heading row, which
    // arrives with the Ticket, shows no Actions.
    for (const ticketId of ["SNTL-1", "SNTL-17"]) {
      await page.goto(`/tickets/${ticketId}`);
      await expect(heading(page, ticketId)).toBeVisible();
      await expect(actionsButton(page, ticketId)).toHaveCount(0);
    }
  });

  test("shows a reader no Actions, also on an Ignored Ticket, whose reason the details show", async ({
    page,
  }) => {
    // hgray, the reader, holds no role (Users).
    await signIn(page, "hgray");

    await page.goto("/tickets/SNTL-12");

    // The heading row, which arrives with the Ticket, shows its values.
    await expect(heading(page, "SNTL-12")).toBeVisible();
    await expect(await headingValue(page, "Status")).toHaveText("Analyzed");
    await expect(actionsButton(page, "SNTL-12")).toHaveCount(0);

    // SNTL-17, which eblack ignored as not shipped (Tickets).
    await page.goto("/tickets/SNTL-17");

    await expect(heading(page, "SNTL-17")).toBeVisible();
    await expect(await headingValue(page, "Status")).toHaveText("Ignored");
    await expect(actionsButton(page, "SNTL-17")).toHaveCount(0);
    await expect(detailTerms(page).nth(1)).toHaveText("Ignore reason");
    await expect(await detail(page, "Ignore reason")).toHaveText("Not shipped");
  });

  test("shows the reason of an Ignored Ticket in its details, right after the assignee", async ({
    page,
  }) => {
    // The Ignored Tickets of the dataset, one for each reason (Tickets). A
    // Ticket of another status shows no reason: the details of SNTL-12,
    // Analyzed, which the test of the heading row and the details lists in
    // full, have none.
    await signIn(page, "asmith");
    for (const [ticketId, ignoredAs] of [
      ["SNTL-8", "CVE rejected"],
      ["SNTL-25", "Other"],
      ["SNTL-28", "CNA policy"],
      ["SNTL-17", "Not shipped"],
    ] as const) {
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);

      await expect(await headingValue(page, "Status")).toHaveText("Ignored");
      await expect(detailTerms(page).nth(0)).toHaveText("Assignee");
      await expect(detailTerms(page).nth(1)).toHaveText("Ignore reason");
      await expect(await detail(page, "Ignore reason")).toHaveText(ignoredAs);
    }

    // SNTL-17, the last, whose assignee is eblack, who ignored it before
    // being deactivated (Users; Tickets): the name follows with the label
    // Inactive (docs/behaviors.md, Representation of a User).
    await expect(await detail(page, "Assignee")).toHaveText(
      /^Eve Black\s*Inactive$/,
    );
    await expectScreenshot(page, "ticket-ignored.png");
  });

  test("opens Ignore… with the reasons that a user can choose, each with its meaning, checks that one is chosen, and asks before discarding it", async ({
    page,
  }) => {
    // SNTL-31, in Analysis, whose CVE-2099-0027 is rejected (Tickets), so
    // the dialog also offers CVE rejected. The test sends no ignore, so it
    // changes no data. At the anchor of the package tree, the page scrolls
    // the line of the dates of the CVE under the compact heading, which
    // covers them, so that their masks do not show over the dialog.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-31#packages");
    await expectOverviewShown(page);
    const datesBox = await part(page, "CVE-2099-0027 Rejected")
      .getByText("Published", { exact: true })
      .boundingBox();
    const tabsBox = await page
      .getByRole("tablist", { name: "Ticket" })
      .boundingBox();
    if (datesBox === null || tabsBox === null) {
      throw new Error("the dates of the CVE or the tabs are not shown");
    }
    expect(datesBox.y + datesBox.height).toBeLessThanOrEqual(
      tabsBox.y + tabsBox.height,
    );
    const actions = actionsButton(page, "SNTL-31");
    // The requests of Ignore Ticket that the page sends.
    const sent: string[] = [];
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname === "/api/v1/tickets/SNTL-31/ignore"
      ) {
        sent.push(request.url());
      }
    });

    // The menu and the dialog open where the page is, which stays there.
    const scrollY = await page.evaluate(() => window.scrollY);
    await actions.click();

    // In Analysis, Rerun convergence follows, below a line, and Make
    // confidential… last, below another.
    const menu = actionsMenu(page, "SNTL-31");
    await expect(menu.getByRole("menuitem")).toHaveText([
      "Ignore…",
      "Ignore as not shipped by SUSE",
      "Mark as duplicate…",
      "Override priority…",
      "Rerun convergence",
      "Make confidential…",
    ]);
    await expect(menu.getByRole("separator")).toHaveCount(3);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-actions-analysis.png");
    const ignore = menu.getByRole("menuitem", { name: "Ignore…", exact: true });

    await pressWhereShown(page, ignore);

    const dialog = ignoreDialog(page, "SNTL-31");
    await expect(
      dialog.getByText(
        "SNTL-31 stops being worked, and accepts no change to its analysis until Reopen.",
        { exact: true },
      ),
    ).toBeVisible();
    await expectReasons(dialog, ["Not shipped", "CVE rejected", "Other"]);
    await expect(reason(dialog, "Not shipped")).toHaveAccessibleDescription(
      "SUSE ships none of the affected software. If SUSE ships it but the issue doesn't affect it, set its tracks to Not affected instead.",
    );
    await expect(reason(dialog, "CVE rejected")).toHaveAccessibleDescription(
      "CVE-2099-0027 is rejected. If the rejection is reverted, SNTL-31 reopens by itself.",
    );
    await expect(reason(dialog, "Other")).toHaveAccessibleDescription(
      "Another reason. SNTL-31 stays ignored until someone reopens it.",
    );
    await expect(reason(dialog, "Not shipped")).toBeFocused();
    const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
    const submit = dialog.getByRole("button", { name: "Ignore", exact: true });
    await expect(cancel).toBeVisible();
    await expect(submit).toBeVisible();
    await expectAccessible(page);

    await chooseReason(dialog, "CVE rejected");

    await expectAccessible(page);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
    await expectScreenshot(page, "ticket-ignore.png");

    // A reason chosen is input: Escape asks before discarding it, and Keep
    // editing keeps it.
    await page.keyboard.press("Escape");

    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(discard).toContainText("SNTL-31 isn't ignored.");
    const keep = discard.getByRole("button", { name: "Keep editing" });
    await expect(keep).toBeFocused();
    await expectAccessible(page);
    await keep.click();
    await expect(discard).toHaveCount(0);
    await expect(reason(dialog, "CVE rejected")).toBeChecked();

    // So does Cancel, and Discard closes the dialog.
    await cancel.click();
    await expect(discard).toContainText("SNTL-31 isn't ignored.");
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect(dialog).toHaveCount(0);
    await expect(actions).toBeFocused();

    // Submitted without a reason, the form sends nothing, and says so at
    // Reason, which it announces, while the focus stays on Ignore.
    await actions.click();
    await pressWhereShown(page, ignore);
    await expectReasons(dialog, ["Not shipped", "CVE rejected", "Other"]);

    await submit.click();

    const check = dialog.getByText("Choose a reason.", { exact: true });
    await expect(check).toBeVisible();
    await expect(announcement(page, "Reason: Choose a reason.")).toBeAttached();
    await expect(submit).toBeFocused();
    expect(sent).toEqual([]);
    await expectAccessible(page);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
    await expectScreenshot(page, "ticket-ignore-check.png");

    // The error goes once a reason is chosen.
    await chooseReason(dialog, "Other");

    await expect(check).toHaveCount(0);
    await cancel.click();
    await discard.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(actions).toBeFocused();
    await expect(await headingValue(page, "Status")).toHaveText("Analysis");
    expect(sent).toEqual([]);
  });

  test("opens Mark as duplicate… with what it does to the duplicates of the Ticket, lists the Tickets that match with the Ticket itself and a duplicate disabled, each with its CVE and its title, finds a Ticket by part of its title, checks the original, shows Sentinel's refusal of a duplicate at the field, and asks before discarding it", async ({
    page,
  }) => {
    // SNTL-21, in Analysis without a CVE, is the original of SNTL-22, which
    // has the package fictional-lz4, and of SNTL-32 (Tickets; Packages,
    // Tracks, and Maintainers).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-21");
    await expectOverviewShown(page);
    const actions = actionsButton(page, "SNTL-21");
    // The requests of Mark as duplicate that the page sends.
    const sent: string[] = [];
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname === "/api/v1/tickets/SNTL-21/duplicate"
      ) {
        sent.push(request.url());
      }
    });

    await (
      await openActions(page, "SNTL-21")
    )
      .getByRole("menuitem", { name: "Mark as duplicate…", exact: true })
      .click();

    const dialog = markDialog(page, "SNTL-21");
    const field = originalField(dialog);
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("");
    await expect(
      dialog.getByText(
        "SNTL-21 becomes a duplicate of the Ticket that you choose, and accepts no change to its analysis until Revert duplicate.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      dialog.getByText(
        "SNTL-22 and SNTL-32, its duplicates, become duplicates of that Ticket too.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(field).toHaveAccessibleDescription(
      "Type its identifier, its CVE ID, part of its title, or a package name to find it.",
    );
    await expect(
      dialog.getByRole("button", { name: "Mark as duplicate", exact: true }),
    ).toBeVisible();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-mark-duplicate.png");

    // SNTL-2 and SNTL-20 to SNTL-29 match the number 2, by identifier
    // (Sentinel docs/features/tickets/tickets.md, Search): the Ticket itself
    // and its duplicate SNTL-22 are disabled, each with its label.
    await field.fill("SNTL-2");

    const options = originalOptions(page);
    await expect(options).toHaveText(
      [2, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29].map(
        (number) => new RegExp(String.raw`^SNTL-${number}(?!\d)`),
      ),
    );
    // SNTL-21 with its own title after No CVE, and SNTL-22, without a CVE
    // and a title, with its package (Tickets).
    const itself = originalOption(page, "SNTL-21");
    await expect(itself).toHaveAttribute("aria-disabled", "true");
    await expect(itself).toContainText("This Ticket");
    await expect(itself).toContainText(
      "No CVE · Fictional heap overflow in fictional-lz4",
    );
    const duplicate = originalOption(page, "SNTL-22");
    await expect(duplicate).toHaveAttribute("aria-disabled", "true");
    await expect(duplicate).toContainText("Duplicate of this Ticket");
    await expect(duplicate).toContainText("No CVE · fictional-lz4");
    await expect(originalOption(page, "SNTL-20")).not.toHaveAttribute(
      "aria-disabled",
    );
    // The confidential SNTL-27 with its lock, and the CVE of SNTL-28, first
    // ingested from MITRE, with its title (Embargoes; CVEs).
    await expect(
      originalOption(page, "SNTL-27").getByRole("img", {
        name: "Confidential",
      }),
    ).toBeAttached();
    await expect(originalOption(page, "SNTL-28")).toContainText(
      "CVE-2099-0026 · Fictional flaw CVE-2099-0026",
    );
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-mark-duplicate-options.png");

    // Part of the title of SNTL-31, its own, which its option shows after its
    // CVE ID in place of the title of its CVE (Tickets; CVEs; Sentinel
    // docs/features/tickets/tickets.md, Search).
    await field.fill("race condition");

    await expect(options).toHaveText([/^SNTL-31(?!\d)/]);
    await expect(originalOption(page, "SNTL-31")).toContainText(
      "CVE-2099-0027 · Fictional race condition in fictional-sudo",
    );
    await expect(originalOption(page, "SNTL-31")).not.toContainText(
      "Fictional flaw",
    );
    await expectAccessible(page);

    // A text that is not an identifier, which no Ticket matches: Enter
    // closes the menu, keeping the text, and then submits the form, which
    // sends nothing.
    await field.fill("SNTL-");
    const noMatch = page.getByText("No Tickets match.", { exact: true });
    await expect(noMatch).toBeVisible();
    await expect(options).toHaveCount(0);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-mark-duplicate-no-match.png");
    await field.press("Enter");
    await expect(noMatch).toHaveCount(0);

    await field.press("Enter");

    await expectAnnouncedFieldError(
      page,
      field,
      "Original",
      "Choose a Ticket, or enter its identifier, such as SNTL-42.",
    );
    expect(sent).toEqual([]);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-mark-duplicate-check.png");

    // SNTL-32 is a duplicate of SNTL-21 itself, which Sentinel refuses with
    // 409 TICKET_DUPLICATE_TARGET_DUPLICATED, changing nothing (Sentinel
    // docs/features/tickets/tickets.md, Mark-as-Duplicate Operation): the
    // error says so, as the option of SNTL-32 and the duplicates of the
    // dialog show it.
    await field.fill("SNTL-32");
    await expect(originalOption(page, "SNTL-32")).toContainText(
      "Duplicate of this Ticket",
    );
    await field.press("Enter");
    await expect(options).toHaveCount(0);
    const refused = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname ===
          "/api/v1/tickets/SNTL-21/duplicate",
    );
    // The reads of the Ticket and of its duplicates after the change, which
    // the screen sends whatever its outcome, and whose data the dialog and
    // the page behind it show.
    const readAgain = Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "GET" &&
          new URL(response.url()).pathname === "/api/v1/tickets/SNTL-21",
      ),
      page.waitForResponse(
        (response) =>
          response.request().method() === "GET" &&
          new URL(response.url()).searchParams.get("duplicate_of_ticket_id") ===
            "SNTL-21",
      ),
    ]);

    await field.press("Enter");

    expect((await refused).status()).toBe(409);
    await expectAnnouncedFieldError(
      page,
      field,
      "Original",
      "SNTL-32 is a duplicate of this Ticket: to make it the original, use Revert duplicate on SNTL-32 first.",
    );
    await expect(field).toHaveValue("SNTL-32");
    await readAgain;
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-mark-duplicate-error.png");

    // Cancel with input asks before discarding it.
    const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
    await cancel.click();

    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(discard).toContainText("SNTL-21 isn't marked as a duplicate.");
    await expect(
      discard.getByRole("button", { name: "Keep editing" }),
    ).toBeFocused();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-mark-duplicate-discard.png");
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect(dialog).toHaveCount(0);
    await expect(actions).toBeFocused();
    await expect(await headingValue(page, "Status")).toHaveText("Analysis");
    await expect(
      (await detail(page, "Duplicates")).getByRole("link"),
    ).toHaveText(["SNTL-22", "SNTL-32"]);
  });

  test("lists in Mark as duplicate… a duplicate of another Ticket disabled with the label of its original, which Sentinel's refusal of it at the field names too", async ({
    page,
  }) => {
    // SNTL-22 is a duplicate of SNTL-21, and SNTL-12 is Analyzed (Tickets).
    // Sentinel refuses SNTL-22 as the original of SNTL-12 with 409
    // TICKET_DUPLICATE_TARGET_DUPLICATED, changing nothing (Sentinel
    // docs/features/tickets/tickets.md, Mark-as-Duplicate Operation).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-12");
    await expectOverviewShown(page);
    const actions = actionsButton(page, "SNTL-12");
    await (
      await openActions(page, "SNTL-12")
    )
      .getByRole("menuitem", { name: "Mark as duplicate…", exact: true })
      .click();
    const dialog = markDialog(page, "SNTL-12");
    const field = originalField(dialog);
    await expect(field).toBeFocused();

    await field.fill("SNTL-22");

    const duplicate = originalOption(page, "SNTL-22");
    await expect(duplicate).toHaveAttribute("aria-disabled", "true");
    await expect(duplicate).toContainText("Duplicate of SNTL-21");
    // Enter closes the menu, keeping the identifier typed, and then submits
    // the form.
    await field.press("Enter");
    await expect(originalOptions(page)).toHaveCount(0);
    const refused = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname ===
          "/api/v1/tickets/SNTL-12/duplicate",
    );

    await field.press("Enter");

    expect((await refused).status()).toBe(409);
    await expectAnnouncedFieldError(
      page,
      field,
      "Original",
      "SNTL-22 is a duplicate of SNTL-21: choose SNTL-21 instead.",
    );
    await expect(field).toHaveValue("SNTL-22");
    await expectAccessible(page);

    const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
    await cancel.click();
    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(discard).toContainText("SNTL-12 isn't marked as a duplicate.");
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect(dialog).toHaveCount(0);
    await expect(actions).toBeFocused();
    await expect(await headingValue(page, "Status")).toHaveText("Analyzed");
  });

  test("keeps Actions at the end of the heading row at 320 CSS pixels, and its menu inside the window", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-12");
    await expectOverviewShown(page);
    const actions = actionsButton(page, "SNTL-12");
    await expect(actions).toBeInViewport();
    expect(await scrollsHorizontally(page)).toBe(false);
    // The row wraps, and Actions stays at the end of its line, at the end
    // of the details below it, in one column.
    const actionsBox = await actions.boundingBox();
    const detailsBox = await part(page, "Details").boundingBox();
    if (actionsBox === null || detailsBox === null) {
      throw new Error("the heading row or the details are not shown");
    }
    expect(
      Math.abs(
        actionsBox.x + actionsBox.width - (detailsBox.x + detailsBox.width),
      ),
    ).toBeLessThanOrEqual(1);

    const menu = await openActions(page, "SNTL-12");

    await expect(menu.getByRole("menuitem")).toHaveCount(4);
    const menuBox = await menu.boundingBox();
    expect(menuBox?.x).toBeGreaterThanOrEqual(0);
    expect((menuBox?.x ?? 0) + (menuBox?.width ?? 0)).toBeLessThanOrEqual(320);
    expect(await scrollsHorizontally(page)).toBe(false);
    await expectAccessible(page);
  });

  test(
    "ignores a Ticket with the reason chosen in Ignore…, announced with the focus on Actions, which then offers Reopen",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, in Analysis and assigned to asmith, who
      // creates it, and who stays its assignee (Sentinel
      // docs/features/tickets/tickets.md, Auto-Assignment on Unassigned
      // Tickets).
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const status = await headingValue(page, "Status");
      await expect(status).toHaveText("Analysis");
      const actions = actionsButton(page, ticketId);

      await (
        await openActions(page, ticketId)
      )
        .getByRole("menuitem", { name: "Ignore…", exact: true })
        .click();

      // Without a CVE, the dialog offers no CVE rejected.
      const dialog = ignoreDialog(page, ticketId);
      await expectReasons(dialog, ["Not shipped", "Other"]);
      await chooseReason(dialog, "Other");
      await dialog.getByRole("button", { name: "Ignore", exact: true }).click();

      await expect(dialog).toHaveCount(0);
      await expect(status).toHaveText("Ignored");
      await expect(
        announcement(page, "Ignored as Other, assigned to you."),
      ).toHaveCount(1);
      await expect(actions).toBeFocused();
      await expect(detailTerms(page).nth(1)).toHaveText("Ignore reason");
      await expect(await detail(page, "Ignore reason")).toHaveText("Other");
      await expect(await detail(page, "Assignee")).toHaveText("Alice Smith");

      const menu = await openActions(page, ticketId);
      await expect(menu.getByRole("menuitem")).toHaveText([
        "Reopen",
        "Make confidential…",
      ]);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
    },
  );

  test(
    "ignores a Ticket whose CVE is rejected as CVE rejected, which keeps its assignee",
    { tag: "@changes-data" },
    async ({ page }) => {
      // SNTL-31, in Analysis, assigned to bwilson, whose CVE-2099-0027 is
      // rejected (Tickets), which no other test of this project relies on:
      // every other test that opens it is read-only, in the project that
      // runs first. An ignore keeps the assignee of an assigned Ticket
      // (Sentinel docs/features/tickets/tickets.md, Auto-Assignment on
      // Unassigned Tickets).
      await signIn(page, "asmith");
      await page.goto("/tickets/SNTL-31");
      await expectOverviewShown(page);
      const status = await headingValue(page, "Status");
      await expect(status).toHaveText("Analysis");
      const actions = actionsButton(page, "SNTL-31");

      await (
        await openActions(page, "SNTL-31")
      )
        .getByRole("menuitem", { name: "Ignore…", exact: true })
        .click();

      const dialog = ignoreDialog(page, "SNTL-31");
      await chooseReason(dialog, "CVE rejected");
      await dialog.getByRole("button", { name: "Ignore", exact: true }).click();

      await expect(dialog).toHaveCount(0);
      await expect(status).toHaveText("Ignored");
      await expect(
        announcement(page, "Ignored as CVE rejected, assigned to Bob Wilson."),
      ).toHaveCount(1);
      await expect(actions).toBeFocused();
      await expect(detailTerms(page).nth(1)).toHaveText("Ignore reason");
      await expect(await detail(page, "Ignore reason")).toHaveText(
        "CVE rejected",
      );
      await expect(await detail(page, "Assignee")).toHaveText("Bob Wilson");
    },
  );

  test(
    "ignores a Ticket as not shipped by SUSE at once, announced with the focus on Actions",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, in Analysis and assigned to asmith, who
      // creates it.
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const status = await headingValue(page, "Status");
      await expect(status).toHaveText("Analysis");
      const actions = actionsButton(page, ticketId);

      const menu = await openActions(page, ticketId);
      await menu
        .getByRole("menuitem", {
          name: "Ignore as not shipped by SUSE",
          exact: true,
        })
        .click();

      await expect(
        announcement(page, "Ignored as Not shipped, assigned to you."),
      ).toHaveCount(1);
      await expect(menu).toHaveCount(0);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(status).toHaveText("Ignored");
      await expect(actions).toBeFocused();
      await expect(detailTerms(page).nth(1)).toHaveText("Ignore reason");
      await expect(await detail(page, "Ignore reason")).toHaveText(
        "Not shipped",
      );
    },
  );

  test(
    "shows in Ignore… a failure of the ignore at the top of the form, announced while the focus stays on Ignore, keeping the reason",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, which asmith creates, then ignores
      // through the API once the dialog is open: the screen does not read it
      // again, so the dialog sends the ignore, which Sentinel refuses with
      // 409, changing nothing (Sentinel docs/features/tickets/tickets.md,
      // Ignore Ticket).
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const status = await headingValue(page, "Status");
      await expect(status).toHaveText("Analysis");
      const actions = actionsButton(page, ticketId);
      await (
        await openActions(page, ticketId)
      )
        .getByRole("menuitem", { name: "Ignore…", exact: true })
        .click();
      const dialog = ignoreDialog(page, ticketId);
      await expect(reason(dialog, "Not shipped")).toBeFocused();
      await ignoreTicket(page, ticketId);
      await chooseReason(dialog, "Other");
      const refused = page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          new URL(response.url()).pathname ===
            `/api/v1/tickets/${ticketId}/ignore`,
      );
      // The read of the Ticket after the change, which the screen sends
      // whatever its outcome.
      const readAgain = page.waitForResponse(
        (response) =>
          response.request().method() === "GET" &&
          new URL(response.url()).pathname === `/api/v1/tickets/${ticketId}`,
      );

      await dialog.getByRole("button", { name: "Ignore", exact: true }).click();

      expect((await refused).status()).toBe(409);
      const failure =
        "This can't be done in the current state, which may have changed. Check it and try again.";
      await expect(dialog.getByText(failure, { exact: true })).toBeVisible();
      // The error is announced, and the focus stays on Ignore
      // (docs/behaviors.md, Accessibility, Announcements).
      await expect(announcement(page, failure)).toBeAttached();
      await expect(
        dialog.getByRole("button", { name: "Ignore", exact: true }),
      ).toBeFocused();
      await expect(reason(dialog, "Other")).toBeChecked();
      await readAgain;
      await expectAccessible(page);

      // The screen behind the dialog shows the Ticket as Sentinel has it.
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      const discard = page.getByRole("dialog", { name: "Discard changes?" });
      await discard
        .getByRole("button", { name: "Discard", exact: true })
        .click();

      await expect(dialog).toHaveCount(0);
      await expect(actions).toBeFocused();
      await expect(status).toHaveText("Ignored");
      await expect(announcement(page, "Ignored as")).toHaveCount(0);
      const menu = await openActions(page, ticketId);
      await expect(menu.getByRole("menuitem")).toHaveText([
        "Reopen",
        "Make confidential…",
      ]);
    },
  );

  test(
    "marks a Ticket as a duplicate of an original chosen in Original, then reverts the duplicate, each announced with the focus on Actions",
    { tag: "@changes-data" },
    async ({ page }) => {
      // Two Tickets of this test's own, in Analysis and assigned to asmith,
      // who creates them.
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      const original = await createTicket(page);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const status = await headingValue(page, "Status");
      await expect(status).toHaveText("Analysis");
      await expect(await detail(page, "Duplicates")).toHaveText("None");
      const actions = actionsButton(page, ticketId);

      await (
        await openActions(page, ticketId)
      )
        .getByRole("menuitem", { name: "Mark as duplicate…", exact: true })
        .click();

      // Without duplicates, the dialog says nothing of them once their
      // read has arrived.
      const dialog = markDialog(page, ticketId);
      const field = originalField(dialog);
      await expect(field).toBeFocused();
      await expect(dialog.getByText(/duplicates/)).toHaveCount(0);
      await field.fill(original);
      const option = originalOption(page, original);
      await expect(option).toContainText("Analysis");
      await expect(option).not.toHaveAttribute("aria-disabled");
      await option.click();
      await expect(field).toHaveValue(original);
      await dialog
        .getByRole("button", { name: "Mark as duplicate", exact: true })
        .click();

      await expect(dialog).toHaveCount(0);
      await expect(status).toHaveText("Duplicated");
      await expect(
        announcement(page, `Marked as a duplicate of ${original}.`),
      ).toHaveCount(1);
      await expect(actions).toBeFocused();
      await expect(
        (await detail(page, "Original")).getByRole("link", {
          name: original,
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        detailTerms(page).filter({ hasText: /^Duplicates$/ }),
      ).toHaveCount(0);

      const menu = await openActions(page, ticketId);
      await expect(menu.getByRole("menuitem")).toHaveText([
        "Revert duplicate",
        "Make confidential…",
      ]);
      await menu
        .getByRole("menuitem", { name: "Revert duplicate", exact: true })
        .click();

      // Without packages, the Ticket returns to Analysis, and asmith stays
      // its assignee (Sentinel docs/features/tickets/tickets.md,
      // Revert-Duplicate Operation).
      await expect(
        announcement(page, "Duplicate reverted: Analysis, assigned to you."),
      ).toHaveCount(1);
      await expect(menu).toHaveCount(0);
      await expect(status).toHaveText("Analysis");
      await expect(actions).toBeFocused();
      await expect(await detail(page, "Duplicates")).toHaveText("None");
      await expect(
        detailTerms(page).filter({ hasText: /^Original$/ }),
      ).toHaveCount(0);
      await expect(await detail(page, "Assignee")).toHaveText("Alice Smith");
    },
  );

  test(
    "reopens an Ignored Ticket, which makes the user its assignee, announced with the focus on Actions",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, which asmith creates and ignores.
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      await ignoreTicket(page, ticketId);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const status = await headingValue(page, "Status");
      await expect(status).toHaveText("Ignored");
      const actions = actionsButton(page, ticketId);

      const menu = await openActions(page, ticketId);
      await expect(menu.getByRole("menuitem")).toHaveText([
        "Reopen",
        "Make confidential…",
      ]);
      await menu.getByRole("menuitem", { name: "Reopen", exact: true }).click();

      // Without packages, the Ticket returns to Analysis (Sentinel
      // docs/features/tickets/tickets.md, Ignored).
      await expect(
        announcement(page, "Reopened: Analysis, assigned to you."),
      ).toHaveCount(1);
      await expect(menu).toHaveCount(0);
      await expect(status).toHaveText("Analysis");
      await expect(actions).toBeFocused();
      await expect(await detail(page, "Assignee")).toHaveText("Alice Smith");
    },
  );

  test(
    "reruns the convergence of a Ticket, which says in the message area that it started, with the focus on Actions, and keeps the message on another tab of the Ticket",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, in Analysis. Sentinel publishes the
      // workflow to the broker of the backend, where no worker runs it, so
      // the rerun changes nothing (Sentinel docs/features/tickets/tickets.md,
      // Rerun Ticket Convergence; Sentinel
      // docs/features/platform/example-dataset.md, Operating a Dataset
      // Backend).
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const status = await headingValue(page, "Status");
      await expect(status).toHaveText("Analysis");
      const actions = actionsButton(page, ticketId);

      // Without a CVE, Set severity… and Associate CVE… follow Override
      // priority….
      const menu = await openActions(page, ticketId);
      await expect(menu.getByRole("menuitem")).toHaveText([
        "Ignore…",
        "Ignore as not shipped by SUSE",
        "Mark as duplicate…",
        "Override priority…",
        "Set severity…",
        "Associate CVE…",
        "Rerun convergence",
        "Make confidential…",
      ]);
      await expect(menu.getByRole("separator")).toHaveCount(3);
      await menu
        .getByRole("menuitem", { name: "Rerun convergence", exact: true })
        .click();

      await expect(
        page
          .getByRole("main")
          .getByText("Convergence started.", { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Dismiss" })).toBeVisible();
      await expect(menu).toHaveCount(0);
      await expect(actions).toBeFocused();
      await expect(status).toHaveText("Analysis");

      // Audit log, a tab of the same screen, keeps the message
      // (docs/behaviors.md, Outcome of a Change). The pointer stays over the
      // message, whose countdown then waits, while the keyboard opens the
      // tab.
      const message = messageArea(page).getByText("Convergence started.", {
        exact: true,
      });
      await message.hover();
      await page
        .getByRole("tab", { name: "Audit log", exact: true })
        .press("Enter");
      await expect(page).toHaveURL(`/tickets/${ticketId}/audit-log`);
      await expect(
        page.getByRole("tab", { name: "Audit log", selected: true }),
      ).toBeVisible();
      await expect(message).toBeVisible();
    },
  );

  test(
    "shows the message that the convergence started over the content, which moves neither Actions nor the columns as it appears and as Dismiss removes it, at the top of the page and below the compact heading",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, in Analysis, whose rerun changes nothing
      // (above), in a window lower than its page, so that the page scrolls
      // until the compact heading shows (docs/design-system.md, Main
      // Content; Detail Screens).
      await page.setViewportSize({ width: 1280, height: 400 });
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const title = heading(page, ticketId);
      const actions = actionsButton(page, ticketId);
      const area = messageArea(page);
      const message = area.getByText("Convergence started.", { exact: true });
      const scrollY = () => page.evaluate(() => window.scrollY);
      // Where Actions, the heading of the first section of the side column,
      // and Add package in the main column show, and how far the page has
      // scrolled.
      const layout = async () => ({
        actions: await actions.boundingBox(),
        side: await part(page, "Details")
          .getByRole("heading", { name: "Details", exact: true })
          .boundingBox(),
        main: await part(page, "Packages")
          .getByRole("button", { name: "Add package", exact: true })
          .boundingBox(),
        scrollY: await scrollY(),
      });

      for (const scrolled of [false, true]) {
        if (scrolled) {
          await page.evaluate(() => {
            window.scrollTo(0, 100);
          });
          await expect.poll(scrollY).toBe(100);
          await expect(title).toHaveCSS("font-size", "16px");
          // Once the scroll padding at the top of the page, and with it the
          // offset of the side column, which sticks below the compact
          // heading, have followed its height, which ends with the tabs
          // (src/components/fixed-top.ts).
          const tab = page.getByRole("tab", { name: "Overview", exact: true });
          await expect
            .poll(async () => {
              const box = await tab.boundingBox();
              const padding = await page.evaluate(() =>
                Number.parseFloat(
                  getComputedStyle(document.documentElement).scrollPaddingTop,
                ),
              );
              return box === null
                ? Infinity
                : Math.abs(box.y + box.height - padding);
            })
            .toBeLessThanOrEqual(1);
        }
        const before = await layout();
        expect(before.actions).not.toBeNull();
        expect(before.side).not.toBeNull();
        expect(before.main).not.toBeNull();

        const menu = await openActions(page, ticketId);
        await pressWhereShown(
          page,
          menu.getByRole("menuitem", {
            name: "Rerun convergence",
            exact: true,
          }),
        );

        // The pointer over the message keeps it while the test measures:
        // its countdown waits (docs/behaviors.md, Outcome of a Change).
        await expect(message).toBeVisible();
        await expect(menu).toHaveCount(0);
        await expect(actions).toBeFocused();
        await message.hover();
        expect(await layout()).toEqual(before);
        await expectAccessible(page);

        // A press of the pointer on Dismiss leaves the focus on Actions
        // (docs/behaviors.md, Accessibility, Focus after an action).
        await area
          .getByRole("button", { name: "Dismiss", exact: true })
          .click();

        await expect(area).toHaveCount(0);
        await expect(actions).toBeFocused();
        expect(await layout()).toEqual(before);
      }
    },
  );

  test(
    "keeps the element that takes the focus from the keyboard clear of a message that stays, also at the end of the page, which F6 and Shift+Tab reach from the message",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, which asmith creates and then ignores
      // once the screen shows it in Analysis: the screen does not read it
      // again, so it still offers Rerun convergence, which Sentinel refuses
      // with 409 TICKET_INVALID_TRANSITION (Sentinel
      // docs/features/tickets/tickets.md, Rerun Ticket Convergence). The
      // message of that failure stays until the user dismisses it
      // (docs/behaviors.md, Outcome of a Change). The window is too narrow
      // for two columns, so the sections of the side column follow the
      // parts, and the last element of the content, the avatar of asmith
      // among the participants, lies at the start of the window, where the
      // message area floats; and it is lower than the page, which scrolls
      // (docs/design-system.md, Main Content; Detail Screens).
      await page.setViewportSize({ width: 1100, height: 450 });
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const status = await headingValue(page, "Status");
      await expect(status).toHaveText("Analysis");
      await ignoreTicket(page, ticketId);
      const actions = actionsButton(page, ticketId);
      const avatar = part(page, "Participants")
        .getByRole("toolbar", { name: "Participants" })
        .getByRole("link", { name: "Alice Smith", exact: true });
      const area = messageArea(page);
      const text =
        "This can't be done in the current state, which may have changed. Check it and try again.";
      const scrollY = () => page.evaluate(() => window.scrollY);

      const menu = await openActions(page, ticketId);
      await menu
        .getByRole("menuitem", { name: "Rerun convergence", exact: true })
        .click();

      await expect(area.getByText(text, { exact: true })).toBeVisible();
      // The screen reads the Ticket again, which shows it Ignored, with its
      // reason.
      await expect(status).toHaveText("Ignored");
      await expect(await detail(page, "Ignore reason")).toHaveText("Other");
      await expect(actions).toBeFocused();
      await expectAccessible(page);

      // Checks that the element with the focus shows whole in the window,
      // clear of the message area.
      const height = page.viewportSize()?.height ?? 0;
      const expectFocusClear = async () => {
        const focused = await focusedElement(page);
        const areaBox = await area.boundingBox();
        if (focused === null || areaBox === null) {
          throw new Error("no element has the focus, or the area is gone");
        }
        const { name, box } = focused;
        expect(box.y, `the top of ${name}`).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height, `the bottom of ${name}`).toBeLessThanOrEqual(
          height,
        );
        expect(overlaps(box, areaBox), `${name} under the message area`).toBe(
          false,
        );
      };

      // At the end of the page, F6 moves the focus to the message, which
      // takes it itself and leaves the page where it is; Shift+Tab moves it
      // from there to the last element of the content, which the room at
      // the end of the content keeps above the area, then to the element
      // before it (docs/behaviors.md, Accessibility, Keyboard).
      await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
      });
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              Math.ceil(window.scrollY + window.innerHeight) >=
              document.documentElement.scrollHeight,
          ),
        )
        .toBe(true);
      const end = await scrollY();
      await page.keyboard.press("F6");

      await expect(
        area.getByRole("group", { name: text, exact: true }),
      ).toBeFocused();
      expect(await scrollY()).toBe(end);

      await page.keyboard.press("Shift+Tab");

      await expect(avatar).toBeFocused();
      await expectFocusClear();

      await page.keyboard.press("Shift+Tab");

      await expect(avatar).not.toBeFocused();
      await expectFocusClear();

      // With the avatar under the area, Tab moves the focus back onto it,
      // and the window scrolls it above the area, then to Dismiss, the last
      // element of the page.
      const avatarBox = await avatar.boundingBox();
      const areaBox = await area.boundingBox();
      if (avatarBox === null || areaBox === null) {
        throw new Error("the avatar or the area is not shown");
      }
      await page.evaluate((by) => {
        window.scrollBy(0, by);
      }, avatarBox.y - areaBox.y);
      await expect
        .poll(async () => {
          const moved = await avatar.boundingBox();
          return moved !== null && overlaps(moved, areaBox);
        })
        .toBe(true);

      await page.keyboard.press("Tab");

      await expect(avatar).toBeFocused();
      await expectFocusClear();

      await page.keyboard.press("Tab");

      await expect(
        area.getByRole("button", { name: "Dismiss", exact: true }),
      ).toBeFocused();
    },
  );

  test("shows the message that the convergence started at the bottom of the window over the content, with its line of the time left across its width under reduced motion", async ({
    page,
  }) => {
    // SNTL-12, Analyzed, as the dataset loads it: its rerun changes no data
    // that a screen shows, neither the Ticket nor its audit log (above;
    // Sentinel docs/features/tickets/tickets.md, Rerun Ticket
    // Convergence), so the test takes the reference before the tests that
    // change such data (docs/conventions.md, End-to-End Tests). Under reduced
    // motion, the line of the time left stands across the whole width of
    // the message, and the pointer over the message keeps it while the
    // screenshot is taken: its countdown waits (docs/behaviors.md,
    // Outcome of a Change; docs/design-system.md, Messages; Focus and
    // Motion).
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-12");
    await expectOverviewShown(page);
    const menu = await openActions(page, "SNTL-12");
    await menu
      .getByRole("menuitem", { name: "Rerun convergence", exact: true })
      .click();

    const message = messageArea(page).getByText("Convergence started.", {
      exact: true,
    });
    await expect(message).toBeVisible();
    await expect(menu).toHaveCount(0);
    await message.hover();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-message.png");
  });

  test(
    "says that a Ticket is no longer Ignored when it was reopened behind the screen, and then shows its current status",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, which asmith creates and ignores, then
      // reopens through the API once the screen shows it Ignored: the screen
      // does not read it again, so it still offers Reopen, which Sentinel
      // refuses with 409 TICKET_INVALID_TRANSITION (Sentinel
      // docs/features/tickets/tickets.md, Reopen Ticket).
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      await ignoreTicket(page, ticketId);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const status = await headingValue(page, "Status");
      await expect(status).toHaveText("Ignored");
      const actions = actionsButton(page, ticketId);
      const reopened = await sendFromPage(
        page,
        `/api/v1/tickets/${ticketId}/reopen`,
      );
      expect(reopened.status, "the status of Reopen Ticket").toBe(200);

      const menu = await openActions(page, ticketId);
      await expect(menu.getByRole("menuitem")).toHaveText([
        "Reopen",
        "Make confidential…",
      ]);
      await menu.getByRole("menuitem", { name: "Reopen", exact: true }).click();

      await expect(
        page
          .getByRole("main")
          .getByText(`${ticketId} is no longer Ignored.`, { exact: true }),
      ).toBeVisible();
      await expect(menu).toHaveCount(0);
      await expect(actions).toBeFocused();
      // The screen reads the Ticket again, which shows its current status.
      await expect(status).toHaveText("Analysis");
      await expect(announcement(page, "Reopened")).toHaveCount(0);
    },
  );
});

// The dialog of an action of Actions, by its title.
function actionDialog(page: Page, title: string) {
  return page.getByRole("dialog", { name: title, exact: true });
}

// Opens an item of Actions, which opens its dialog, and returns the dialog
// once it shows.
async function openActionDialog(
  page: Page,
  ticketId: string,
  item: string,
  title: string,
) {
  const menu = await openActions(page, ticketId);
  await menu.getByRole("menuitem", { name: item, exact: true }).click();
  const dialog = actionDialog(page, title);
  await expect(dialog).toBeVisible();
  return dialog;
}

// A CVE ID that no other Ticket of the backend holds, for a test that
// associates it: the dataset holds CVE-2099-0001 to CVE-2099-0027 (Sentinel
// docs/features/platform/example-dataset.md, CVEs).
function unusedCveId(): string {
  return `CVE-2098-${String(Math.floor(Math.random() * 90_000_000) + 10_000_000)}`;
}

test.describe("the corrections of a Ticket", () => {
  test("offers Set severity… and Associate CVE… after Override priority… on a Ticket without a CVE, whose dialogs choose its priority and its severity and ask for confirmation of the CVE ID", async ({
    page,
  }) => {
    // SNTL-21, without a CVE, in Analysis, has the severity High set by
    // asmith (Tickets).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-21");
    await expectOverviewShown(page);
    const actions = actionsButton(page, "SNTL-21");

    const menu = await openActions(page, "SNTL-21");

    await expect(menu.getByRole("menuitem")).toHaveText([
      "Ignore…",
      "Ignore as not shipped by SUSE",
      "Mark as duplicate…",
      "Override priority…",
      "Set severity…",
      "Associate CVE…",
      "Rerun convergence",
      "Make confidential…",
    ]);
    await expect(menu.getByRole("separator")).toHaveCount(3);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-actions-without-cve.png");
    await menu
      .getByRole("menuitem", { name: "Override priority…", exact: true })
      .click();

    // Its automatic priority is P3, of the severity High without deciding
    // evidence, without an override (Priorities). The reference shows the
    // dialog on this Ticket, without a CVE, whose part CVE has no dates,
    // which the reference would mask above the dialog.
    const override = actionDialog(page, "Override the priority of SNTL-21");
    const automatic = override.getByRole("radio", { name: "Automatic" });
    await expect(automatic).toBeChecked();
    await expect(automatic).toBeFocused();
    await expect(automatic).toHaveAccessibleDescription(
      "The automatic priority, now P3.",
    );
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-override-priority.png");
    await page.keyboard.press("Escape");
    await expect(override).toHaveCount(0);
    await expect(actions).toBeFocused();

    await (
      await openActions(page, "SNTL-21")
    )
      .getByRole("menuitem", { name: "Set severity…", exact: true })
      .click();

    const severity = actionDialog(page, "Set the severity of SNTL-21");
    const high = severity.getByRole("radio", { name: "High", exact: true });
    await expect(high).toBeChecked();
    await expect(high).toBeFocused();
    await expect(
      severity.getByRole("radio", { name: "Not set", exact: true }),
    ).toHaveAccessibleDescription(
      "SNTL-21 can't become Analyzed without a severity.",
    );
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-set-severity.png");
    await page.keyboard.press("Escape");
    await expect(severity).toHaveCount(0);
    await expect(actions).toBeFocused();

    const associate = await openActionDialog(
      page,
      "SNTL-21",
      "Associate CVE…",
      "Associate a CVE with SNTL-21",
    );
    const field = associate.getByRole("textbox", { name: "CVE ID" });
    await expect(field).toBeFocused();
    await field.fill("cve-2099-1234");
    await associate
      .getByRole("button", { name: "Associate CVE", exact: true })
      .click();

    // The confirmation names the CVE ID as the form sends it.
    const confirmation = actionDialog(
      page,
      "Associate CVE-2099-1234 with SNTL-21?",
    );
    await expect(
      confirmation.getByText(
        "SNTL-21 takes its severity from the CVSS assessments of CVE-2099-1234, in place of the severity High set by hand, and Sentinel fetches the CVE from its sources.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      confirmation.getByRole("button", { name: "Cancel" }),
    ).toBeFocused();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-associate-cve-confirm.png");

    // Cancel returns to the form, and the question discards its input.
    await confirmation.getByRole("button", { name: "Cancel" }).click();
    await expect(confirmation).toHaveCount(0);
    await expect(field).toHaveValue("cve-2099-1234");
    // The focus returns to the button that asked for confirmation.
    await expect(
      associate.getByRole("button", { name: "Associate CVE", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    const discard = actionDialog(page, "Discard changes?");
    await expect(
      discard.getByText("No CVE is associated with SNTL-21.", { exact: true }),
    ).toBeVisible();
    await expectAccessible(page);
    await discard.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(associate).toHaveCount(0);
    await expect(actions).toBeFocused();
    await expect(part(page, "CVE").getByText("No CVE.")).toBeVisible();
  });

  test("shows at the field that another Ticket holds the CVE, as a link to that Ticket, and changes nothing", async ({
    page,
  }) => {
    // CVE-2099-0012 is the CVE of SNTL-12 (Tickets), so Sentinel refuses it
    // for SNTL-21 with 409 TICKET_CVE_CONFLICT before any change (Sentinel
    // docs/features/tickets/tickets.md, CVE Resolution Behavior).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-21");
    await expectOverviewShown(page);
    const dialog = await openActionDialog(
      page,
      "SNTL-21",
      "Associate CVE…",
      "Associate a CVE with SNTL-21",
    );
    const field = dialog.getByRole("textbox", { name: "CVE ID" });
    await field.fill("CVE-2099-0012");
    await dialog.getByRole("button", { name: "Associate CVE" }).click();
    const confirmation = actionDialog(
      page,
      "Associate CVE-2099-0012 with SNTL-21?",
    );

    await confirmation.getByRole("button", { name: "Associate CVE" }).click();

    await expect(confirmation).toHaveCount(0);
    await expect(field).toHaveAccessibleDescription(
      "Such as CVE-2099-1234. CVE-2099-0012 is already the CVE of SNTL-12.",
    );
    // The error is announced, and the focus returns to Associate CVE, which
    // opened the confirmation (docs/behaviors.md, Accessibility,
    // Announcements; Dialogs).
    await expect(
      announcement(
        page,
        "CVE ID: CVE-2099-0012 is already the CVE of SNTL-12.",
      ),
    ).toBeAttached();
    await expect(
      dialog.getByRole("button", { name: "Associate CVE" }),
    ).toBeFocused();
    await expect(
      dialog.getByRole("link", { name: "SNTL-12", exact: true }),
    ).toHaveAttribute("href", "/tickets/SNTL-12");
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-associate-cve-conflict.png");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await actionDialog(page, "Discard changes?")
      .getByRole("button", { name: "Discard", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await expect(part(page, "CVE").getByText("No CVE.")).toBeVisible();
  });

  test(
    "sets, changes, and clears the override of the priority, which the heading row shows with each announcement",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, without a CVE and without a severity, so
      // not yet prioritizable (Sentinel docs/features/tickets/ticket-priority.md,
      // Decision Table).
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const actions = actionsButton(page, ticketId);
      const priority = page
        .getByRole("main")
        .getByRole("button", { name: /^(P\d|Not yet prioritizable)/ })
        .first();
      await expect(priority).toHaveAccessibleName("Not yet prioritizable");
      const title = `Override the priority of ${ticketId}`;

      for (const [choice, name, text] of [
        ["P2", "P2, override", "Priority overridden: P2."],
        ["P1", "P1, override", "Priority overridden: P1."],
        [
          "Automatic",
          "Not yet prioritizable",
          "Priority override cleared: not yet prioritizable.",
        ],
      ] as const) {
        const dialog = await openActionDialog(
          page,
          ticketId,
          "Override priority…",
          title,
        );
        if (choice === "P2") {
          // The first dialog, of the Ticket not yet prioritizable.
          await expect(
            dialog.getByRole("radio", { name: "Automatic", exact: true }),
          ).toHaveAccessibleDescription(
            "The automatic priority, not yet prioritizable now.",
          );
          await expectAccessible(page);
        }
        await dialog
          .getByRole("radiogroup", { name: "Priority" })
          .getByText(choice, { exact: true })
          .click();
        await dialog.getByRole("button", { name: "Save", exact: true }).click();

        await expect(dialog).toHaveCount(0);
        await expect(announcement(page, text)).toHaveCount(1);
        await expect(priority).toHaveAccessibleName(name);
        await expect(actions).toBeFocused();
      }
    },
  );

  test(
    "sets and removes the severity of a Ticket without a CVE, which the heading row shows with the automatic priority that it gives",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, without a CVE and without a severity.
      // High without exploitation evidence gives the automatic priority P3
      // (Sentinel docs/features/tickets/ticket-priority.md, Decision Table).
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const severity = await headingValue(page, "Severity");
      await expect(severity).toHaveText("Severity not set");
      const title = `Set the severity of ${ticketId}`;

      let dialog = await openActionDialog(
        page,
        ticketId,
        "Set severity…",
        title,
      );
      await expect(
        dialog.getByRole("radio", { name: "Not set", exact: true }),
      ).toBeChecked();
      await dialog
        .getByRole("radiogroup", { name: "Severity" })
        .getByText("High", { exact: true })
        .click();
      await dialog.getByRole("button", { name: "Save", exact: true }).click();

      await expect(dialog).toHaveCount(0);
      await expect(announcement(page, "Severity set to High.")).toHaveCount(1);
      await expect(severity).toHaveText("High");
      await expect(await headingValue(page, "Priority")).toHaveText("P3");

      dialog = await openActionDialog(page, ticketId, "Set severity…", title);
      await dialog
        .getByRole("radiogroup", { name: "Severity" })
        .getByText("Not set", { exact: true })
        .click();
      await dialog.getByRole("button", { name: "Save", exact: true }).click();

      await expect(dialog).toHaveCount(0);
      await expect(announcement(page, "Severity removed.")).toHaveCount(1);
      await expect(severity).toHaveText("Severity not set");
    },
  );

  test(
    "associates a CVE once confirmed, after which the screen shows the CVE, its CVSS assessments, its sources, and its affected versions, and Actions no longer offers Set severity… and Associate CVE…",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, without a CVE, and a CVE that Sentinel
      // does not know, of which it creates a record (Sentinel
      // docs/features/tickets/tickets.md, CVE Resolution Behavior).
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      const cveId = unusedCveId();
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const actions = actionsButton(page, ticketId);
      const dialog = await openActionDialog(
        page,
        ticketId,
        "Associate CVE…",
        `Associate a CVE with ${ticketId}`,
      );
      await dialog.getByRole("textbox", { name: "CVE ID" }).fill(cveId);
      await dialog.getByRole("button", { name: "Associate CVE" }).click();
      const confirmation = actionDialog(
        page,
        `Associate ${cveId} with ${ticketId}?`,
      );

      await confirmation.getByRole("button", { name: "Associate CVE" }).click();

      await expect(dialog).toHaveCount(0);
      await expect(announcement(page, `${cveId} associated.`)).toHaveCount(1);
      await expect(actions).toBeFocused();
      await expect(await headingValue(page, "CVE")).toHaveText(cveId);
      await expect(part(page, cveId)).toBeVisible();
      // The parts that the CVE brings read theirs, whose outcomes show once
      // the reads arrive: the CVSS assessments or none, and the sources or
      // none.
      await expect(
        cvssTable(page).or(
          part(page, "CVSS assessments").getByText("No CVSS assessments.", {
            exact: true,
          }),
        ),
      ).toBeVisible();
      await expect(
        sources(page)
          .getByRole("listitem")
          .first()
          .or(sources(page).getByText("No sources.", { exact: true })),
      ).toBeVisible();
      const menu = await openActions(page, ticketId);
      await expect(
        menu.getByRole("menuitem", { name: "Override priority…" }),
      ).toBeVisible();
      await expect(
        menu.getByRole("menuitem", { name: "Set severity…" }),
      ).toHaveCount(0);
      await expect(
        menu.getByRole("menuitem", { name: "Associate CVE…" }),
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
      await page.getByRole("tab", { name: "Affected versions" }).click();
      await expect(page).toHaveURL(`/tickets/${ticketId}/affected-versions`);
      await expect(
        affectedPanel(page).getByText(
          "Sentinel has no version data for this CVE.",
        ),
      ).toBeVisible();
    },
  );
});

// The label Confidential of the heading row of a confidential Ticket.
function confidentialLabel(page: Page) {
  return page.getByRole("main").getByText("Confidential", { exact: true });
}

// The term of the Coordinated Release Date in the details, which shows
// while the Ticket is confidential or has a date.
function releaseTerm(page: Page) {
  return detailTerms(page).filter({ hasText: /^Coordinated Release Date$/ });
}

// The pencil of the Coordinated Release Date in the details.
function releasePencil(page: Page) {
  return part(page, "Details").getByRole("button", {
    name: "Edit Coordinated Release Date",
    exact: true,
  });
}

// The dialog of the Coordinated Release Date, by the Ticket whose date it
// edits.
function releaseDialog(page: Page, ticketId: string) {
  return actionDialog(page, `Edit the Coordinated Release Date of ${ticketId}`);
}

// The parts of the field Coordinated Release Date of its dialog, in their
// order: the day, the month, the year, the hour, and the minute.
function releaseParts(dialog: Locator) {
  return dialog
    .getByRole("group", { name: "Coordinated Release Date", exact: true })
    .getByRole("spinbutton");
}

// A date and time in the time zone of the browser, as a date and time field
// takes it.
interface LocalDateTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

// A date and time well after the creation of every Ticket, which the tests
// type into the field: its parts, the digits typed from the day of the
// field, and the date and time as the screen shows it.
const SET_RELEASE: LocalDateTime = {
  year: 2099,
  month: 11,
  day: 25,
  hour: 14,
  minute: 0,
};
const SET_RELEASE_DIGITS = "251120991400";
const SET_RELEASE_SHOWN = "25 Nov 2099, 14:00";

// The months of a date as the screen shows them, such as 25 Nov 2099, 14:00.
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// A date and time as the screen shows it, such as 25 Nov 2099, 14:00, in its
// parts.
function localDateTimeOf(text: string): LocalDateTime {
  const match = /^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4}), (\d{2}):(\d{2})$/.exec(
    text,
  );
  const month = MONTHS.indexOf(match?.[2] ?? "") + 1;
  if (match === null || month === 0) {
    throw new Error(`not a date and time: ${text}`);
  }
  return {
    year: Number(match[3]),
    month,
    day: Number(match[1]),
    hour: Number(match[4]),
    minute: Number(match[5]),
  };
}

// Expects the parts of the field to show the date and time.
async function expectReleaseParts(parts: Locator, value: LocalDateTime) {
  const { day, month, year, hour, minute } = value;
  for (const [index, number] of [day, month, year, hour, minute].entries()) {
    await expect(parts.nth(index)).toHaveAttribute(
      "aria-valuenow",
      String(number),
    );
  }
}

// The description of the field: the time zone of the browser, named for the
// date and time entered, or for the present instant without one, and the
// same instant in UTC (docs/behaviors.md, Dates and Times, Input), as the
// browser of the test computes them.
async function zoneDescription(
  page: Page,
  value?: LocalDateTime,
): Promise<string> {
  const { zone, iso } = await page.evaluate((local) => {
    const instant =
      local === undefined
        ? new Date()
        : new Date(
            local.year,
            local.month - 1,
            local.day,
            local.hour,
            local.minute,
          );
    return {
      zone:
        new Intl.DateTimeFormat("en-US", { timeZoneName: "long" })
          .formatToParts(instant)
          .find((formatted) => formatted.type === "timeZoneName")?.value ?? "",
      iso: instant.toISOString(),
    };
  }, value);
  if (value === undefined) {
    return `In your time zone, ${zone}.`;
  }
  const utc = `${String(Number(iso.slice(8, 10)))} ${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ""} ${iso.slice(0, 4)}, ${iso.slice(11, 16)}`;
  return `In your time zone, ${zone}: ${utc} UTC.`;
}

// A text as a regular expression that matches it at the end of a longer
// text.
function endingWith(text: string): RegExp {
  return new RegExp(
    `${text.replaceAll(/[.*+?^$()|[\]\\{}]/g, String.raw`\$&`)}$`,
  );
}

test.describe("the confidentiality and the Coordinated Release Date of a Ticket", () => {
  test("asks before making a Ticket confidential, saying who keeps seeing it and that its assignee may lose it, and closes on Cancel without a change", async ({
    page,
  }) => {
    // SNTL-20, in Analysis and not confidential, is assigned to cwhite, a
    // restricted analyst, who cannot be the assignee of a confidential
    // Ticket (Tickets): the screen knows the assignment eligibility of the
    // signed-in user alone, so the confirmation states the unassignment as
    // a condition (Sentinel docs/features/tickets/tickets.md, Set
    // Confidentiality). Its CVE shows its dates above the confirmation,
    // whose masks do not cover it.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-20");
    await expectOverviewShown(page);
    const actions = actionsButton(page, "SNTL-20");

    const confirmation = await openActionDialog(
      page,
      "SNTL-20",
      "Make confidential…",
      "Make SNTL-20 confidential?",
    );

    await expect(
      confirmation.getByText(
        "Only the users who see every Ticket and the maintainers of its packages that are not excluded keep seeing SNTL-20. Every other user loses access to it.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      confirmation.getByText(
        "If Carol White, the assignee, can't be the assignee of a confidential Ticket, SNTL-20 becomes unassigned.",
        { exact: true },
      ),
    ).toBeVisible();
    const cancel = confirmation.getByRole("button", {
      name: "Cancel",
      exact: true,
    });
    await expect(cancel).toBeFocused();
    await expect(
      confirmation.getByRole("button", {
        name: "Make confidential",
        exact: true,
      }),
    ).toBeVisible();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-make-confidential.png");

    await cancel.click();

    await expect(confirmation).toHaveCount(0);
    await expect(actions).toBeFocused();
    await expect(confidentialLabel(page)).toHaveCount(0);
    await expect(await detail(page, "Assignee")).toHaveText("Carol White");
  });

  test("offers Make non-confidential… last in Actions on a confidential Ticket, which asks before disclosing it, saying that the disclosure and the deletion of its access grants can't be undone and that its Coordinated Release Date stays, and closes on Escape without a change", async ({
    page,
  }) => {
    // SNTL-18 is confidential, in Analysis, with an access grant and a
    // Coordinated Release Date (Tickets; Embargoes).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-18");
    await expectOverviewShown(page);
    const actions = actionsButton(page, "SNTL-18");
    const menu = await openActions(page, "SNTL-18");
    await expect(menu.getByRole("menuitem")).toHaveText([
      "Ignore…",
      "Ignore as not shipped by SUSE",
      "Mark as duplicate…",
      "Override priority…",
      "Rerun convergence",
      "Make non-confidential…",
    ]);
    await expect(menu.getByRole("separator")).toHaveCount(3);
    await expectAccessible(page);

    await menu
      .getByRole("menuitem", { name: "Make non-confidential…", exact: true })
      .click();

    const confirmation = actionDialog(page, "Make SNTL-18 non-confidential?");
    for (const text of [
      "Every user can then see SNTL-18. Making it confidential again doesn't undo that disclosure.",
      "Its access grants are deleted, and making it confidential again doesn't restore them.",
      "Its Coordinated Release Date stays, and still decides its deadlines.",
    ]) {
      await expect(confirmation.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(
      confirmation.getByRole("button", { name: "Cancel", exact: true }),
    ).toBeFocused();
    await expect(
      confirmation.getByRole("button", {
        name: "Make non-confidential",
        exact: true,
      }),
    ).toBeVisible();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-make-non-confidential.png");

    await page.keyboard.press("Escape");

    await expect(confirmation).toHaveCount(0);
    await expect(actions).toBeFocused();
    await expect(confidentialLabel(page)).toBeVisible();
  });

  test("opens from the pencil of the Coordinated Release Date in the details its dialog, with the date of the Ticket in the field, the time zone and the same instant in UTC below it, Remove date, Cancel, and Save, and closes it on Cancel without a change", async ({
    page,
  }) => {
    // SNTL-18 is confidential, with a Coordinated Release Date that has not
    // passed (Embargoes).
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-18");
    await expectOverviewShown(page);
    const release = await detail(page, "Coordinated Release Date");
    await expect(release).toHaveText(new RegExp(`^${DATE_TIME}$`));
    const shown = localDateTimeOf((await release.textContent()) ?? "");
    const pencil = releasePencil(page);

    await pencil.click();

    const dialog = releaseDialog(page, "SNTL-18");
    const parts = releaseParts(dialog);
    await expect(parts.first()).toBeFocused();
    await expect(
      dialog.getByText(
        "The date and time agreed with the other parties at which the embargo of SNTL-18 ends. Its deadlines divide the time from its creation to it, and follow the SLA without it.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(parts).toHaveCount(5);
    await expectReleaseParts(parts, shown);
    const description = await zoneDescription(page, shown);
    await expect(dialog.getByText(description, { exact: true })).toBeVisible();
    await expect(parts.first()).toHaveAccessibleDescription(
      endingWith(description),
    );
    for (const name of ["Remove date", "Cancel", "Save"]) {
      await expect(
        dialog.getByRole("button", { name, exact: true }),
      ).toBeVisible();
    }
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-coordinated-release-date.png");

    // The date and time unchanged, Cancel closes the dialog at once.
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();

    await expect(dialog).toHaveCount(0);
    await expect(actionDialog(page, "Discard changes?")).toHaveCount(0);
    await expect(pencil).toBeFocused();
    await expect(release).toHaveText(new RegExp(`^${DATE_TIME}$`));
  });

  test("offers a restricted analyst neither Make confidential… nor Make non-confidential…, and shows the Coordinated Release Date without its pencil", async ({
    page,
  }) => {
    // cwhite holds triage_ticket without manage_confidentiality, as a
    // restricted analyst (Users; Sentinel docs/features/identity/rbac.md,
    // Predefined Roles), and sees SNTL-20, which cwhite created, and the
    // confidential SNTL-18 through an access grant (Tickets). Both are in
    // Analysis.
    await signIn(page, "cwhite");
    for (const ticketId of ["SNTL-20", "SNTL-18"]) {
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);

      const menu = await openActions(page, ticketId);

      await expect(menu.getByRole("menuitem")).toHaveText([
        "Ignore…",
        "Ignore as not shipped by SUSE",
        "Mark as duplicate…",
        "Override priority…",
        "Rerun convergence",
      ]);
      await expect(menu.getByRole("separator")).toHaveCount(2);
      await expectAccessible(page);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
    }

    await expect(await detail(page, "Coordinated Release Date")).toHaveText(
      new RegExp(`^${DATE_TIME}$`),
    );
    await expect(
      part(page, "Details").getByRole("button", {
        name: "Edit assignee",
        exact: true,
      }),
    ).toBeVisible();
    await expect(releasePencil(page)).toHaveCount(0);
  });

  test("shows on Save with only some parts of the Coordinated Release Date the error at the field, announced, and sends nothing", async ({
    page,
  }) => {
    // SNTL-18 is confidential, with a Coordinated Release Date (Embargoes).
    // The check sends no request, so the test changes no data.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-18");
    await expectOverviewShown(page);
    const release = await detail(page, "Coordinated Release Date");
    const shownText = (await release.textContent()) ?? "";
    // The requests of Set Coordinated Release Date that the page sends.
    const sent: string[] = [];
    page.on("request", (request) => {
      if (
        request.method() === "PATCH" &&
        new URL(request.url()).pathname ===
          "/api/v1/tickets/SNTL-18/coordinated-release-date"
      ) {
        sent.push(request.url());
      }
    });
    await releasePencil(page).click();
    const dialog = releaseDialog(page, "SNTL-18");
    const parts = releaseParts(dialog);
    const day = parts.first();
    await expect(day).toBeFocused();
    // Another date and time, whose minute, which keeps the focus, Backspace
    // then empties: the field holds only some of its parts.
    await page.keyboard.type(SET_RELEASE_DIGITS);
    await expect(parts.last()).toBeFocused();
    await page.keyboard.press("Backspace");
    await expect(parts.last()).toHaveText("––");

    const save = dialog.getByRole("button", { name: "Save", exact: true });
    await save.click();

    const incomplete = "Enter the day, the month, the year, and the time.";
    await expect(dialog.getByText(incomplete, { exact: true })).toBeVisible();
    await expect(
      announcement(page, `Coordinated Release Date: ${incomplete}`),
    ).toBeAttached();
    await expect(save).toBeFocused();
    await expect(day).toHaveAccessibleDescription(endingWith(incomplete));
    expect(sent).toEqual([]);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-coordinated-release-date-error.png");

    // Cancel asks before discarding the input, and Discard closes the
    // dialog.
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await actionDialog(page, "Discard changes?")
      .getByRole("button", { name: "Discard", exact: true })
      .click();

    await expect(dialog).toHaveCount(0);
    await expect(release).toHaveText(shownText);
    expect(sent).toEqual([]);
  });

  test("asks before Cancel discards another Coordinated Release Date, saying that the date isn't changed, keeps the input on Keep editing, and closes on Discard", async ({
    page,
  }) => {
    // SNTL-18 is confidential, with a Coordinated Release Date (Embargoes).
    // The test sends no change, so it changes no data.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-18");
    await expectOverviewShown(page);
    const release = await detail(page, "Coordinated Release Date");
    const shownText = (await release.textContent()) ?? "";
    const pencil = releasePencil(page);
    await pencil.click();
    const dialog = releaseDialog(page, "SNTL-18");
    const parts = releaseParts(dialog);
    await expect(parts.first()).toBeFocused();
    await page.keyboard.type(SET_RELEASE_DIGITS);
    await expectReleaseParts(parts, SET_RELEASE);
    const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });

    await cancel.click();

    const discard = actionDialog(page, "Discard changes?");
    await expect(
      discard.getByText(
        "The Coordinated Release Date of SNTL-18 isn't changed.",
        { exact: true },
      ),
    ).toBeVisible();
    const keep = discard.getByRole("button", {
      name: "Keep editing",
      exact: true,
    });
    await expect(keep).toBeFocused();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-coordinated-release-date-discard.png");

    await keep.click();

    await expect(discard).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expectReleaseParts(parts, SET_RELEASE);

    await cancel.click();
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect(dialog).toHaveCount(0);
    await expect(pencil).toBeFocused();
    await expect(release).toHaveText(shownText);
  });

  test("opens the dialog of the Coordinated Release Date of a Ticket no longer confidential, which says that the date still decides its deadlines and can't be set again once removed, and asks before Remove date removes it", async ({
    page,
  }) => {
    // SNTL-29, without a CVE, is no longer confidential and keeps its
    // Coordinated Release Date (Tickets; Embargoes). The test cancels the
    // removal and the dialog, so it changes no data.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-29");
    await expectOverviewShown(page);
    await expect(confidentialLabel(page)).toHaveCount(0);
    const release = await detail(page, "Coordinated Release Date");
    await expect(release).toHaveText(new RegExp(`^${DATE_TIME}$`));
    const shownText = (await release.textContent()) ?? "";
    const shown = localDateTimeOf(shownText);
    // The requests of Set Coordinated Release Date that the page sends.
    const sent: string[] = [];
    page.on("request", (request) => {
      if (
        request.method() === "PATCH" &&
        new URL(request.url()).pathname ===
          "/api/v1/tickets/SNTL-29/coordinated-release-date"
      ) {
        sent.push(request.url());
      }
    });
    const pencil = releasePencil(page);

    await pencil.click();

    const dialog = releaseDialog(page, "SNTL-29");
    const parts = releaseParts(dialog);
    await expect(parts.first()).toBeFocused();
    await expect(
      dialog.getByText(
        "SNTL-29 is no longer confidential, but its Coordinated Release Date still decides its deadlines: they divide the time from its creation to it, and follow the SLA without it. Once removed, it can't be set again.",
        { exact: true },
      ),
    ).toBeVisible();
    await expectReleaseParts(parts, shown);
    const remove = dialog.getByRole("button", {
      name: "Remove date",
      exact: true,
    });
    await expect(remove).toBeVisible();
    await expectAccessible(page);
    await expectScreenshot(
      page,
      "ticket-coordinated-release-date-not-confidential.png",
    );

    // Remove date asks for confirmation, since the Ticket can't receive a
    // date again; Cancel returns to the dialog.
    await remove.click();

    const confirmation = actionDialog(
      page,
      "Remove the Coordinated Release Date of SNTL-29?",
    );
    await expect(
      confirmation.getByText(
        "SNTL-29 is no longer confidential, so it can't receive a Coordinated Release Date again, and its deadlines then follow the SLA. This can't be undone.",
        { exact: true },
      ),
    ).toBeVisible();
    const cancelRemoval = confirmation.getByRole("button", {
      name: "Cancel",
      exact: true,
    });
    await expect(cancelRemoval).toBeFocused();
    await expect(
      confirmation.getByRole("button", { name: "Remove date", exact: true }),
    ).toBeVisible();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-coordinated-release-date-remove.png");

    await cancelRemoval.click();

    await expect(confirmation).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expectReleaseParts(parts, shown);

    // The date and time unchanged, Cancel closes the dialog at once.
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();

    await expect(dialog).toHaveCount(0);
    await expect(pencil).toBeFocused();
    await expect(release).toHaveText(shownText);
    expect(sent).toEqual([]);
  });

  test(
    "makes a Ticket confidential, sets its Coordinated Release Date, which decides its deadlines, makes it non-confidential, which keeps the date, and removes the date once confirmed, each announced",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, in Analysis without a CVE and assigned
      // to asmith, who creates it, holds manage_confidentiality, sees every
      // Ticket, and stays its assignee (Sentinel
      // docs/features/tickets/tickets.md, Set Confidentiality). Its
      // unresolved severity gives it the deadlines of the 30-day tier, or
      // of the window up to its Coordinated Release Date (Sentinel
      // docs/features/tickets/ticket-deadlines.md, Coordinated Release
      // Window).
      await signIn(page, "asmith");
      const ticketId = await createTicket(page);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      const actions = actionsButton(page, ticketId);
      await expect(confidentialLabel(page)).toHaveCount(0);
      await expect(releaseTerm(page)).toHaveCount(0);
      const slaRelease = await (
        await detail(page, "QA, release")
      ).textContent();

      // Make confidential…, whose confirmation says nothing of the
      // assignee, the signed-in user, who can be the assignee of a
      // confidential Ticket.
      let confirmation = await openActionDialog(
        page,
        ticketId,
        "Make confidential…",
        `Make ${ticketId} confidential?`,
      );
      await expect(
        confirmation.getByText(
          `Only the users who see every Ticket and the maintainers of its packages that are not excluded keep seeing ${ticketId}. Every other user loses access to it.`,
          { exact: true },
        ),
      ).toBeVisible();
      await expect(confirmation.getByText(/assignee/)).toHaveCount(0);
      await expect(
        confirmation.getByRole("button", { name: "Cancel", exact: true }),
      ).toBeFocused();
      await expectAccessible(page);
      await confirmation
        .getByRole("button", { name: "Make confidential", exact: true })
        .click();

      await expect(confirmation).toHaveCount(0);
      await expect(announcement(page, "Made confidential.")).toHaveCount(1);
      await expect(actions).toBeFocused();
      await expect(confidentialLabel(page)).toBeVisible();
      await expect(releaseTerm(page)).toHaveCount(1);
      await expect(await detail(page, "Coordinated Release Date")).toHaveText(
        "–Not set",
      );
      await expect(await detail(page, "Assignee")).toHaveText("Alice Smith");
      const pencil = releasePencil(page);

      // The dialog opens empty, without Remove date; Save with only the day
      // shows the check at the field, which it announces while the focus
      // stays on Save, and sends nothing.
      await pencil.click();

      let dialog = releaseDialog(page, ticketId);
      const parts = releaseParts(dialog);
      const day = parts.first();
      await expect(day).toBeFocused();
      await expect(
        dialog.getByText(
          `The date and time agreed with the other parties at which the embargo of ${ticketId} ends. Its deadlines divide the time from its creation to it, and follow the SLA without it.`,
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        dialog.getByText(await zoneDescription(page), { exact: true }),
      ).toBeVisible();
      await expect(
        dialog.getByRole("button", { name: "Remove date", exact: true }),
      ).toHaveCount(0);
      await expectAccessible(page);
      await page.keyboard.type("25");
      const save = dialog.getByRole("button", { name: "Save", exact: true });
      await save.click();

      const incomplete = "Enter the day, the month, the year, and the time.";
      await expect(dialog.getByText(incomplete, { exact: true })).toBeVisible();
      await expect(
        announcement(page, `Coordinated Release Date: ${incomplete}`),
      ).toBeAttached();
      await expect(save).toBeFocused();
      await expect(day).toHaveAccessibleDescription(endingWith(incomplete));
      await expectAccessible(page);

      // The whole date and time, from the day, which the user returns to,
      // and which the description shows in UTC too.
      await day.focus();
      await page.keyboard.type(SET_RELEASE_DIGITS);

      await expect(dialog.getByText(incomplete)).toHaveCount(0);
      await expectReleaseParts(parts, SET_RELEASE);
      await expect(
        dialog.getByText(await zoneDescription(page, SET_RELEASE), {
          exact: true,
        }),
      ).toBeVisible();
      await dialog.getByRole("button", { name: "Save", exact: true }).click();

      await expect(dialog).toHaveCount(0);
      await expect(
        announcement(
          page,
          `Coordinated Release Date set to ${SET_RELEASE_SHOWN}.`,
        ),
      ).toHaveCount(1);
      await expect(pencil).toBeFocused();
      await expect(await detail(page, "Coordinated Release Date")).toHaveText(
        SET_RELEASE_SHOWN,
      );
      await expect(await detail(page, "QA, release")).toHaveText(
        SET_RELEASE_SHOWN,
      );

      // Make non-confidential…, whose confirmation says that the date
      // stays.
      confirmation = await openActionDialog(
        page,
        ticketId,
        "Make non-confidential…",
        `Make ${ticketId} non-confidential?`,
      );
      await expect(
        confirmation.getByText(
          "Its Coordinated Release Date stays, and still decides its deadlines.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        confirmation.getByRole("button", { name: "Cancel", exact: true }),
      ).toBeFocused();
      await expectAccessible(page);
      await confirmation
        .getByRole("button", { name: "Make non-confidential", exact: true })
        .click();

      await expect(confirmation).toHaveCount(0);
      await expect(announcement(page, "Made non-confidential.")).toHaveCount(1);
      await expect(actions).toBeFocused();
      await expect(confidentialLabel(page)).toHaveCount(0);
      await expect(await detail(page, "Coordinated Release Date")).toHaveText(
        SET_RELEASE_SHOWN,
      );
      await expect(await detail(page, "QA, release")).toHaveText(
        SET_RELEASE_SHOWN,
      );

      // Remove date on a Ticket no longer confidential asks for
      // confirmation, since the Ticket can't receive a date again.
      await pencil.click();

      dialog = releaseDialog(page, ticketId);
      await expect(
        dialog.getByText(
          `${ticketId} is no longer confidential, but its Coordinated Release Date still decides its deadlines: they divide the time from its creation to it, and follow the SLA without it. Once removed, it can't be set again.`,
          { exact: true },
        ),
      ).toBeVisible();
      await expectReleaseParts(releaseParts(dialog), SET_RELEASE);
      await expectAccessible(page);
      await dialog
        .getByRole("button", { name: "Remove date", exact: true })
        .click();

      confirmation = actionDialog(
        page,
        `Remove the Coordinated Release Date of ${ticketId}?`,
      );
      await expect(
        confirmation.getByText(
          `${ticketId} is no longer confidential, so it can't receive a Coordinated Release Date again, and its deadlines then follow the SLA. This can't be undone.`,
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        confirmation.getByRole("button", { name: "Cancel", exact: true }),
      ).toBeFocused();
      await expectAccessible(page);
      await confirmation
        .getByRole("button", { name: "Remove date", exact: true })
        .click();

      // The details no longer show the date, nor its pencil, which had the
      // focus: the focus moves to the screen's heading.
      await expect(confirmation).toHaveCount(0);
      await expect(dialog).toHaveCount(0);
      await expect(
        announcement(page, "Coordinated Release Date removed."),
      ).toHaveCount(1);
      await expect(releaseTerm(page)).toHaveCount(0);
      await expect(heading(page, ticketId)).toBeFocused();
      await expect(await detail(page, "QA, release")).toHaveText(
        slaRelease ?? "",
      );
    },
  );
});

// The pencil of the title, Edit title and description, at the end of the
// line of the heading of the first part of Overview, which the title that
// the part shows names.
function textPencil(page: Page) {
  return page.getByRole("main").getByRole("button", {
    name: "Edit title and description",
    exact: true,
  });
}

// The dialog of Edit title and description, by the Ticket whose text it
// edits.
function textDialog(page: Page, ticketId: string) {
  return actionDialog(
    page,
    `Edit the title and the description of ${ticketId}`,
  );
}

// The field Title of the dialog of Edit title and description.
function textTitleField(dialog: Locator) {
  return dialog.getByRole("textbox", { name: "Title", exact: true });
}

// The checkbox of the dialog of Edit title and description that gives the
// Ticket the title or the description of its CVE instead of the text of the
// field before it, such as "Use the title of CVE-2099-0027".
function cveChoice(
  dialog: Locator,
  noun: "title" | "description",
  cveId: string,
) {
  return dialog.getByRole("checkbox", {
    name: `Use the ${noun} of ${cveId}`,
    exact: true,
  });
}

// Checks or unchecks a checkbox of the dialog by its label, which a user
// presses: its input is visually hidden beside it.
async function pressCveChoice(
  dialog: Locator,
  noun: "title" | "description",
  cveId: string,
) {
  await dialog
    .getByText(`Use the ${noun} of ${cveId}`, { exact: true })
    .click();
}

// Whether a request is an Update Ticket of the Ticket.
function isTextUpdate(ticketId: string) {
  return (request: Request) =>
    request.method() === "PATCH" &&
    new URL(request.url()).pathname === `/api/v1/tickets/${ticketId}`;
}

// The bodies of the requests of Update Ticket that the page sends for the
// Ticket from now on.
function textUpdatesOf(page: Page, ticketId: string): string[] {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (isTextUpdate(ticketId)(request)) {
      sent.push(request.postData() ?? "");
    }
  });
  return sent;
}

test.describe("the title and the description of a Ticket", () => {
  test("offers an analyst the pencil of the title at the end of the line of its heading, whose dialog holds the Ticket's own text, never the CVE's, gives each text back to the CVE with a checkbox, says what Save removes, checks an empty text, and asks before discarding a change", async ({
    page,
  }) => {
    // SNTL-31 has its own title and no description of its own; its
    // CVE-2099-0027, rejected, has the title that MITRE gave it and the
    // description of the dataset (Tickets; CVEs). The test sends no change,
    // so it changes no data.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-31");
    await expectOverviewShown(page);
    const sent = textUpdatesOf(page, "SNTL-31");
    const title = "Fictional race condition in fictional-sudo";
    const cveTitle = "Fictional flaw CVE-2099-0027";
    const cveDescription =
      "Fictional vulnerability CVE-2099-0027 of the Sentinel example dataset.";
    // The part shows the Ticket's own title and the description of its CVE.
    const first = part(page, title);
    const titleHeading = first.getByRole("heading", {
      level: 2,
      name: title,
      exact: true,
    });
    await expect(
      first.getByText(cveDescription, { exact: true }),
    ).toBeVisible();
    const pencil = first.getByRole("button", {
      name: "Edit title and description",
      exact: true,
    });
    // On the line of the heading, after it, at the end of the part.
    const [headingBox, pencilBox, partBox] = await Promise.all([
      titleHeading.boundingBox(),
      pencil.boundingBox(),
      first.boundingBox(),
    ]);
    if (headingBox === null || pencilBox === null || partBox === null) {
      throw new Error("the heading, the pencil, or the part is not shown");
    }
    expect(pencilBox.x).toBeGreaterThanOrEqual(headingBox.x + headingBox.width);
    expect(pencilBox.y).toBeLessThan(headingBox.y + headingBox.height);
    expect(pencilBox.y + pencilBox.height).toBeGreaterThan(headingBox.y);
    expect(
      Math.abs(partBox.x + partBox.width - (pencilBox.x + pencilBox.width)),
    ).toBeLessThanOrEqual(1);

    await pencil.click();

    const dialog = textDialog(page, "SNTL-31");
    await expect(
      dialog.getByText(
        "A title or a description written here takes the place of that of CVE-2099-0027 for every user. CVE-2099-0027 keeps its own.",
        { exact: true },
      ),
    ).toBeVisible();
    // Title holds the Ticket's own title, and the title of the CVE describes
    // its checkbox, unchecked.
    const titleField = textTitleField(dialog);
    const useTitle = cveChoice(dialog, "title", "CVE-2099-0027");
    await expect(titleField).toBeFocused();
    await expect(titleField).toHaveValue(title);
    await expect(useTitle).not.toBeChecked();
    await expect(useTitle).toHaveAccessibleDescription(cveTitle);
    // Without a description of its own, the Ticket shows the CVE's:
    // Description is empty and disabled, and its checkbox checked.
    const descriptionField = dialog.getByRole("textbox", {
      name: "Description",
      exact: true,
    });
    const useDescription = cveChoice(dialog, "description", "CVE-2099-0027");
    await expect(descriptionField).toHaveValue("");
    await expect(descriptionField).toBeDisabled();
    await expect(descriptionField).toHaveAccessibleDescription(
      "What the issue is, who reported it, and where it is discussed.",
    );
    await expect(useDescription).toBeChecked();
    await expect(useDescription).toHaveAccessibleDescription(cveDescription);
    const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
    const save = dialog.getByRole("button", { name: "Save", exact: true });
    await expect(cancel).toBeVisible();
    await expect(save).toBeVisible();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-edit-text.png");

    // Checked, the checkbox of the title disables its field, which keeps the
    // Ticket's own title, and the line below the field, with which the
    // checkbox is read, says that Save removes it, as the form announces.
    await pressCveChoice(dialog, "title", "CVE-2099-0027");

    const removes = "Save removes SNTL-31's own title.";
    await expect(useTitle).toBeChecked();
    await expect(titleField).toBeDisabled();
    await expect(titleField).toHaveValue(title);
    await expect(useTitle).toHaveAccessibleDescription(
      `${cveTitle} ${removes}`,
    );
    await expect(
      dialog.getByRole("status").getByText(removes, { exact: true }),
    ).toBeAttached();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-edit-text-remove.png");

    // Unchecked, it gives the field back with its text, without the line.
    await pressCveChoice(dialog, "title", "CVE-2099-0027");

    await expect(useTitle).not.toBeChecked();
    await expect(titleField).toBeEnabled();
    await expect(titleField).toHaveValue(title);
    await expect(dialog.getByText(removes)).toHaveCount(0);
    await expect(useTitle).toHaveAccessibleDescription(cveTitle);

    // Description unchecked and left empty: Save shows at the field, and
    // announces, that it needs a text or the CVE's, keeps the focus, and
    // sends nothing.
    await pressCveChoice(dialog, "description", "CVE-2099-0027");
    await expect(useDescription).not.toBeChecked();
    await expect(descriptionField).toBeEnabled();

    await save.click();

    const needed =
      "Enter a description, or use the description of CVE-2099-0027.";
    await expect(dialog.getByText(needed, { exact: true })).toBeVisible();
    await expect(announcement(page, `Description: ${needed}`)).toBeAttached();
    await expect(save).toBeFocused();
    await expect(descriptionField).toHaveAccessibleDescription(
      endingWith(needed),
    );
    expect(sent).toEqual([]);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-edit-text-error.png");

    // A checkbox that differs from the dialog as it opened is input: Cancel
    // asks before discarding it, and Discard closes the dialog.
    await cancel.click();

    const discard = actionDialog(page, "Discard changes?");
    await expect(
      discard.getByText(
        "The title and the description of SNTL-31 aren't changed.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      discard.getByRole("button", { name: "Keep editing", exact: true }),
    ).toBeFocused();
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-edit-text-discard.png");
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect(dialog).toHaveCount(0);
    await expect(pencil).toBeFocused();
    await expect(titleHeading).toBeVisible();
    expect(sent).toEqual([]);
  });

  test("opens the dialog of a Ticket without a CVE without checkboxes, its title required and its description optional, and checks that it keeps a title", async ({
    page,
  }) => {
    // SNTL-21, without a CVE, has its own title and description (Tickets).
    // The test sends no change, so it changes no data.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-21");
    await expectOverviewShown(page);
    const sent = textUpdatesOf(page, "SNTL-21");
    const pencil = textPencil(page);

    await pencil.click();

    const dialog = textDialog(page, "SNTL-21");
    await expect(
      dialog.getByText(
        "A title or a description written here takes the place of that of a CVE associated with SNTL-21 later.",
        { exact: true },
      ),
    ).toBeVisible();
    const titleField = textTitleField(dialog);
    await expect(titleField).toBeFocused();
    await expect(titleField).toHaveValue(
      "Fictional heap overflow in fictional-lz4",
    );
    await expect(titleField).toHaveAccessibleDescription(
      "Required without a CVE.",
    );
    const descriptionField = dialog.getByRole("textbox", {
      name: "Description (optional)",
      exact: true,
    });
    await expect(descriptionField).toBeEnabled();
    await expect(descriptionField).toHaveValue(
      "Reported on a fictional upstream issue tracker before any CVE was requested.",
    );
    await expect(dialog.getByRole("checkbox")).toHaveCount(0);
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-edit-text-without-cve.png");

    // Title emptied: Save shows at the field, and announces, that the Ticket
    // needs a title, keeps the focus, and sends nothing.
    await titleField.fill("");
    const save = dialog.getByRole("button", { name: "Save", exact: true });
    await save.click();

    await expect(
      dialog.getByText("Enter a title.", { exact: true }),
    ).toBeVisible();
    await expect(announcement(page, "Title: Enter a title.")).toBeAttached();
    await expect(save).toBeFocused();
    await expect(titleField).toHaveAccessibleDescription(
      endingWith("Enter a title."),
    );
    expect(sent).toEqual([]);
    await expectAccessible(page);

    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await actionDialog(page, "Discard changes?")
      .getByRole("button", { name: "Discard", exact: true })
      .click();

    await expect(dialog).toHaveCount(0);
    await expect(pencil).toBeFocused();
    expect(sent).toEqual([]);
  });

  test("describes the checkbox of the title of a CVE without one by No title, beside the Ticket's own title", async ({
    page,
  }) => {
    // SNTL-18, confidential, which asmith created and sees, has its own title
    // and description; its CVE-2099-0018 has no title, since only NVD
    // ingests it, and the description of the dataset (Tickets; CVEs). The
    // test sends no change, so it changes no data.
    await signIn(page, "asmith");
    await page.goto("/tickets/SNTL-18");
    await expectOverviewShown(page);

    await textPencil(page).click();

    const dialog = textDialog(page, "SNTL-18");
    const titleField = textTitleField(dialog);
    await expect(titleField).toBeFocused();
    await expect(titleField).toHaveValue(
      "Fictional authentication bypass in fictional-openssh",
    );
    const useTitle = cveChoice(dialog, "title", "CVE-2099-0018");
    await expect(useTitle).not.toBeChecked();
    await expect(useTitle).toHaveAccessibleDescription("No title");
    await expect(
      dialog.getByRole("textbox", { name: "Description", exact: true }),
    ).toHaveValue(
      "Reported privately by a fictional researcher; coordinated on a fictional distribution list.",
    );
    const useDescription = cveChoice(dialog, "description", "CVE-2099-0018");
    await expect(useDescription).not.toBeChecked();
    await expect(useDescription).toHaveAccessibleDescription(
      "Fictional vulnerability CVE-2099-0018 of the Sentinel example dataset.",
    );
    await expectAccessible(page);
    await expectScreenshot(page, "ticket-edit-text-cve-without-text.png");
  });

  test("shows a user who does not hold triage_ticket the title without its pencil", async ({
    page,
  }) => {
    // hgray, the reader, holds no role and sees SNTL-31, which is not
    // confidential (Users; Tickets).
    await signIn(page, "hgray");
    await page.goto("/tickets/SNTL-31");
    await expectOverviewShown(page);

    const title = "Fictional race condition in fictional-sudo";
    await expect(
      part(page, title).getByRole("heading", {
        level: 2,
        name: title,
        exact: true,
      }),
    ).toBeVisible();
    await expect(textPencil(page)).toHaveCount(0);
  });

  test(
    "gives a Ticket a title and a description of its own, which the first part then shows, and gives the title back to its CVE, without one, each announced and recorded in the audit log",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, without a text of its own, with a CVE
      // that neither the dataset nor another test holds, of which Sentinel
      // creates a placeholder without a title or a description (Sentinel
      // docs/features/tickets/tickets.md, CVE Resolution Behavior; Title and
      // Description).
      await signIn(page, "asmith");
      const cveId = unusedCveId();
      const ticketId = await createTicket(page, cveId);
      await page.goto(`/tickets/${ticketId}`);
      await expectOverviewShown(page);
      await expect(
        part(page, "No title").getByText("No description.", { exact: true }),
      ).toBeVisible();
      const pencil = textPencil(page);
      const title = "Fictional use-after-free in fictional-libtiff";
      const description =
        "Reported by a fictional researcher on a fictional mailing list.";

      // The dialog opens with both checkboxes checked, each described by
      // the absence of the CVE's text, and the first takes the focus, since
      // it disables Title.
      await pencil.click();

      const dialog = textDialog(page, ticketId);
      const titleField = textTitleField(dialog);
      const descriptionField = dialog.getByRole("textbox", {
        name: "Description",
        exact: true,
      });
      const useTitle = cveChoice(dialog, "title", cveId);
      const useDescription = cveChoice(dialog, "description", cveId);
      await expect(useTitle).toBeChecked();
      await expect(useTitle).toBeFocused();
      await expect(useTitle).toHaveAccessibleDescription("No title");
      await expect(titleField).toBeDisabled();
      await expect(useDescription).toBeChecked();
      await expect(useDescription).toHaveAccessibleDescription(
        "No description.",
      );
      await expect(descriptionField).toBeDisabled();
      await expectAccessible(page);
      await pressCveChoice(dialog, "title", cveId);
      await titleField.fill(title);
      await pressCveChoice(dialog, "description", cveId);
      await descriptionField.fill(description);
      let update = page.waitForRequest(isTextUpdate(ticketId));

      await dialog.getByRole("button", { name: "Save", exact: true }).click();

      expect((await update).postDataJSON()).toEqual({ title, description });
      await expect(dialog).toHaveCount(0);
      await expect(
        announcement(page, "Title and description changed."),
      ).toHaveCount(1);
      await expect(pencil).toBeFocused();
      const own = part(page, title);
      await expect(
        own.getByRole("heading", { level: 2, name: title, exact: true }),
      ).toBeVisible();
      await expect(own.getByText(description, { exact: true })).toBeVisible();

      // The dialog opens with the Ticket's own texts, which take the place
      // of the CVE's; the checkbox of the title gives the title back to the
      // CVE, and Save sends only the title.
      await pencil.click();

      await expect(dialog).toBeVisible();
      await expect(titleField).toHaveValue(title);
      await expect(titleField).toBeFocused();
      await expect(useTitle).not.toBeChecked();
      await expect(descriptionField).toHaveValue(description);
      await expect(useDescription).not.toBeChecked();
      await pressCveChoice(dialog, "title", cveId);
      await expect(useTitle).toHaveAccessibleDescription(
        `No title Save removes ${ticketId}'s own title.`,
      );
      update = page.waitForRequest(isTextUpdate(ticketId));

      await dialog.getByRole("button", { name: "Save", exact: true }).click();

      expect((await update).postDataJSON()).toEqual({ title: null });
      await expect(dialog).toHaveCount(0);
      await expect(announcement(page, "Title changed.")).toHaveCount(1);
      await expect(pencil).toBeFocused();
      // The CVE has no title, so the part shows none, with the Ticket's own
      // description.
      await expect(
        part(page, "No title").getByText(description, { exact: true }),
      ).toBeVisible();

      // The audit log records each change.
      await page.goto(`/tickets/${ticketId}/audit-log?kind=text`);

      await expect(
        event(page, `Alice Smith set the title of the Ticket to “${title}”`),
      ).toBeVisible();
      await expect(
        event(
          page,
          `Alice Smith set the description of the Ticket to “${description}”`,
        ),
      ).toBeVisible();
      await expect(
        event(page, `Alice Smith removed the title “${title}” of the Ticket`),
      ).toBeVisible();
      await expect(events(page)).toHaveCount(3);
    },
  );
});

test("shows a maintainer the tracks of a Ticket that wait for them", async ({
  page,
}) => {
  // dbrown, without a role, maintains fictional-openssl of SNTL-12, whose
  // track waits for their submission, and not fictional-zlib (Packages,
  // Tracks, and Maintainers).
  await signIn(page, "dbrown");

  // At the top of the screen, which shows the track that waits for them.
  await page.goto("/tickets/SNTL-12");

  const packages = part(page, "Packages");
  const waiting = packages.getByText("Needs your action", { exact: true });
  await expect(waiting).toHaveCount(1);
  await expect(
    packages
      .getByRole("listitem")
      .filter({
        has: page.getByText("SUSE:FLES-15-SP7:Update", { exact: true }),
      })
      .last()
      .getByText("Needs your action"),
  ).toBeVisible();
  // A maintainer without a role edits nothing and adds no package
  // (docs/screen-map.md, Roles, Principles).
  await expect(
    packages.getByRole("button", {
      name: /^(?:(?:Actions|Affectedness) of|Add package$)/,
    }),
  ).toHaveCount(0);
  await expectOverviewShown(page);
  await expectScreenshot(page, "ticket-maintainer.png");

  // The popover of a Product shows its details without actions.
  await packages
    .getByRole("button", {
      name: "Fictional Linux Enterprise Server 15 SP7",
      exact: true,
    })
    .click();
  const product = page.getByRole("dialog", {
    name: "Fictional Linux Enterprise Server 15 SP7",
  });
  await expect(product).toBeFocused();
  await expect(product.getByRole("definition").first()).toHaveText("Eligible");
  await expect(product.getByRole("menu")).toHaveCount(0);
});

test("shows a maintainer the access grants of a confidential Ticket, without Grant access and Revoke access", async ({
  page,
}) => {
  // dbrown, without a role, sees SNTL-18 as the maintainer of
  // fictional-openssh (Packages, Tracks, and Maintainers).
  await signIn(page, "dbrown");

  await page.goto("/tickets/SNTL-18");
  // Once the parts above it have arrived, so that they do not move it.
  await expectOverviewShown(page);
  await part(page, "Participants")
    .getByRole("button", { name: "Access grants" })
    .click();

  const dialog = page.getByRole("dialog", { name: "Access grants" });
  await expect(dialog.getByRole("listitem")).toHaveCount(1);
  await expect(dialog).toBeFocused();
  await expect(dialog.getByRole("combobox")).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: /^Revoke access/ }),
  ).toHaveCount(0);
});

test("shows Not found for a Ticket that the user cannot see", async ({
  page,
}) => {
  // hgray, the reader, sees no confidential Ticket: hgray holds no role,
  // maintains no package, and holds no access grant (Users). SNTL-27 is
  // confidential (Embargoes).
  await signIn(page, "hgray");

  await page.goto("/tickets/SNTL-27");

  await expect(heading(page, "Not found")).toBeVisible();
  await expect(
    page.getByText("This page doesn't exist, or you don't have access to it."),
  ).toBeVisible();
});

// The address of a CVE, /cves/{cve_id}, which leads to the Ticket screen of
// its Ticket in place of itself in the browser history (docs/screen-map.md,
// Contract URLs; Browser History). Each CVE of the dataset has one Ticket:
// CVE-2099-0001 that of SNTL-1, and CVE-2099-0019 that of the confidential
// SNTL-19, without access grant (Sentinel
// docs/features/platform/example-dataset.md, CVEs; Tickets).
test.describe("the address of a CVE", () => {
  test("leads to the Ticket of the CVE, to which back does not return", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page.goto("/cves/CVE-2099-0001");

    await expect(heading(page, "SNTL-1")).toBeVisible();
    await expect(page).toHaveURL("/tickets/SNTL-1");
    await expect(
      page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Tickets" }),
    ).toHaveAttribute("aria-current", "page");
    await page.goBack();
    await expect(page).toHaveURL("/tickets?view=new");
  });

  test("leads to the Ticket of a CVE ID with its prefix in lower case", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page.goto("/cves/cve-2099-0001");

    await expect(heading(page, "SNTL-1")).toBeVisible();
    await expect(page).toHaveURL("/tickets/SNTL-1");
  });

  test("shows Not found for a CVE that does not exist, and stays at the address", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page.goto("/cves/CVE-2099-9999");

    await expect(heading(page, "Not found")).toBeVisible();
    await expect(
      page.getByText(
        "This page doesn't exist, or you don't have access to it.",
      ),
    ).toBeVisible();
    await expect(page).toHaveURL("/cves/CVE-2099-9999");
  });

  test("shows Not found for the CVE of a Ticket that the user cannot see", async ({
    page,
  }) => {
    // hgray, the reader, sees no confidential Ticket (Users).
    await signIn(page, "hgray");

    await page.goto("/cves/CVE-2099-0019");

    await expect(heading(page, "Not found")).toBeVisible();
    await expect(page).toHaveURL("/cves/CVE-2099-0019");
  });

  test("leads to Sign in without a session, and after the sign-in to the Ticket of the CVE, whose heading takes the focus", async ({
    page,
  }) => {
    await page.goto("/cves/CVE-2099-0001");
    await expect(heading(page, "Sign in")).toBeVisible();

    await submitSignIn(page, "asmith", DATASET_PASSWORD);

    await expect(heading(page, "SNTL-1")).toBeFocused();
    await expect(page).toHaveURL("/tickets/SNTL-1");
  });
});
