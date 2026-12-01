import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import "../../styles.css";
import type { TicketDetail } from "../../api/generated/model";
import { fictionalCve, fictionalTicketDetail } from "../../test-api";
import {
  boxOf,
  colorOf,
  FG,
  FG_MUTED,
  layoutWidth,
  prepareEachTest,
  region,
  renderTicket,
  showingTicket,
} from "./test-support";

// The title and the description of Overview, the first part of the main
// column of the first tab of the Ticket screen
// (src/routes/ticket-overview/description.tsx; docs/screens/ticket.md,
// Title and description; docs/design-system.md, Ticket Title), at the
// browser's default text size, in the light theme.

prepareEachTest();

// The Ticket's own text, and that of its CVE (fictionalCve).
const OWN_TITLE = "Fictional heap overflow in fictional-lz4";
const OWN_DESCRIPTION =
  "Reported on a fictional upstream issue tracker before any CVE was requested.";
const CVE_TITLE = "Fictional flaw CVE-2099-0012";
const CVE_DESCRIPTION = "A fictional description of CVE-2099-0012.";

// Renders the screen of SNTL-12 with the fields, and waits until the part,
// the region named by its heading, shows that heading.
async function renderPart(fields: Partial<TicketDetail>, name: string) {
  showingTicket(fictionalTicketDetail(fields));
  const { screen } = await renderTicket();
  const part = region(screen, name);
  const heading = part.getByRole("heading", { level: 2, name, exact: true });
  await expect.element(heading).toBeVisible();
  return { screen, part, heading };
}

describe("the title and the description", () => {
  test("names the part by the Ticket's own title, its level-two heading, in fg, and shows the title of its CVE nowhere", async () => {
    const { part } = await renderPart({ title: OWN_TITLE }, OWN_TITLE);

    expect(colorOf(part.getByText(OWN_TITLE, { exact: true }).element())).toBe(
      FG,
    );
    expect(document.body.textContent).not.toContain(CVE_TITLE);
  });

  test("names the part by the title of its CVE for a Ticket without a title of its own", async () => {
    const { part } = await renderPart({ title: null }, CVE_TITLE);

    expect(colorOf(part.getByText(CVE_TITLE, { exact: true }).element())).toBe(
      FG,
    );
  });

  test("names the part by the Ticket's own title for a Ticket without a CVE", async () => {
    await renderPart({ title: OWN_TITLE, cve: null }, OWN_TITLE);
  });

  test.each([
    ["whose CVE has no title", { cve: fictionalCve({ title: null }) }],
    ["without a CVE", { cve: null }],
  ])(
    "names the part No title, in fg-muted, for a Ticket without a title of its own %s",
    async (_, fields) => {
      const { part } = await renderPart({ title: null, ...fields }, "No title");

      expect(
        colorOf(part.getByText("No title", { exact: true }).element()),
      ).toBe(FG_MUTED);
    },
  );

  test("shows the Ticket's own description below the title, and the description of its CVE nowhere", async () => {
    // A description short enough to fit beside the title on its row, so that
    // it shows below the title only as the body of the part, not as a wrap.
    const own = "Reported upstream.";
    const { part, heading } = await renderPart({ description: own }, CVE_TITLE);

    const description = part.getByText(own, { exact: true });
    await expect.element(description).toBeVisible();
    expect(boxOf(description).top).toBeGreaterThanOrEqual(
      boxOf(heading).bottom,
    );
    expect(document.body.textContent).not.toContain(CVE_DESCRIPTION);
  });

  test("shows the description of its CVE for a Ticket without a description of its own", async () => {
    const { part } = await renderPart({ description: null }, CVE_TITLE);

    await expect
      .element(part.getByText(CVE_DESCRIPTION, { exact: true }))
      .toBeVisible();
  });

  test("shows the Ticket's own description for a Ticket without a CVE", async () => {
    const { part } = await renderPart(
      { title: OWN_TITLE, description: OWN_DESCRIPTION, cve: null },
      OWN_TITLE,
    );

    await expect
      .element(part.getByText(OWN_DESCRIPTION, { exact: true }))
      .toBeVisible();
  });

  test.each([
    [
      "whose CVE has no description",
      { cve: fictionalCve({ description: null }) },
    ],
    ["without a CVE", { cve: null }],
  ])(
    "says No description., in fg-muted, for a Ticket without a description of its own %s",
    async (_, fields) => {
      const { part } = await renderPart(
        { title: OWN_TITLE, description: null, ...fields },
        OWN_TITLE,
      );

      const absent = part.getByText("No description.", { exact: true });
      await expect.element(absent).toBeVisible();
      expect(colorOf(absent.element())).toBe(FG_MUTED);
    },
  );

  test("cuts a description longer than four lines to them with Show more, which shows it whole", async () => {
    const description = Array.from(
      { length: 40 },
      (_, index) => `Fictional sentence ${index + 1} of a long description.`,
    ).join(" ");
    const { part } = await renderPart({ description }, CVE_TITLE);

    const more = part.getByRole("button", { name: "Show more" });
    await expect.element(more).toHaveAttribute("aria-expanded", "false");
    expect(boxOf(part.getByText(description)).height).toBe(4 * 24);

    await more.click();

    await expect
      .element(part.getByRole("button", { name: "Show less" }))
      .toHaveAttribute("aria-expanded", "true");
    expect(boxOf(part.getByText(description)).height).toBeGreaterThan(4 * 24);
  });

  test("shows the title and the description as plain text, without a link of an address or an element of markup", async () => {
    const title = "Fictional <b>flaw</b> at https://fictional.example/advisory";
    const description =
      "Discussed at https://fictional.example/advisory, with a <i>patch</i> and **no** markup.";
    const { part } = await renderPart({ title, description }, title);

    await expect
      .element(part.getByText(description, { exact: true }))
      .toBeVisible();
    expect(part.getByRole("link").elements()).toHaveLength(0);
  });

  test("comes first in the main column, before the CVE, on the screen and in the order of the page", async () => {
    const { screen, part } = await renderPart({}, CVE_TITLE);

    const parts = screen.getByRole("heading", { level: 2 });
    await expect.element(parts.first()).toHaveAccessibleName(CVE_TITLE);
    await expect.element(parts.nth(1)).toHaveAccessibleName("CVE-2099-0012");
    const cve = region(screen, "CVE-2099-0012");
    expect(boxOf(part).bottom).toBeLessThanOrEqual(boxOf(cve).top);
    expect(
      part.element().compareDocumentPosition(cve.element()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test("breaks a word of the title longer than its line anywhere, so that the page does not scroll sideways at 320 CSS pixels", async () => {
    await page.viewport(320, 640);
    // A word of 80 characters, without a point where it could break.
    const title = `Fictional ${"overflow".repeat(10)}`;

    const { heading } = await renderPart({ title }, title);

    expect(document.documentElement.scrollWidth).toBe(layoutWidth());
    expect(boxOf(heading).right).toBeLessThanOrEqual(layoutWidth());
    // On several lines of 24 px.
    expect(boxOf(heading).height).toBeGreaterThan(2 * 24);
  });
});
