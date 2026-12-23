import type { Page } from "@playwright/test";
import {
  expect,
  expectAttentionCounts,
  expectViewCounts,
  signIn,
  test,
} from "./fixtures";

// The language of the UI (docs/architecture.md, Scope and System Boundary;
// docs/behaviors.md, Style): English, laid out and operated from left to
// right, whatever the language of the browser. React Aria follows the language
// of the browser, unless the UI sets its own (src/app.tsx), in the names and
// the descriptions that it adds, in the search of an item by its first
// letters, and in the direction of the arrow keys and of the popovers. It
// reads that language as its module loads, so the tests set that of the
// browser itself, against a backend loaded with Sentinel's example dataset
// (Sentinel docs/features/platform/example-dataset.md, Users; Tickets).

// Signs in as the analyst asmith, whose landing is the New view of the
// Ticket list, and checks that the browser reports the language.
async function openTicketList(page: Page, language: string) {
  await signIn(page, "asmith");
  expect(
    await page.evaluate(() => navigator.language),
    "the language of the browser",
  ).toBe(language);
}

test.describe("with the browser in Italian", () => {
  test.use({ locale: "it-IT" });

  test("names the clear button of a search field in English", async ({
    page,
  }) => {
    await openTicketList(page, "it-IT");

    await page.getByRole("searchbox", { name: "Search Tickets" }).fill("curl");

    await expect(
      page.getByRole("button", { name: "Clear search", exact: true }),
    ).toBeVisible();
  });

  test("describes the sorting of a table in English", async ({ page }) => {
    await openTicketList(page, "it-IT");

    // The New view sorts by priority, P1 first. The pattern leaves the name of
    // the column open: the table gives React Aria none, so the description
    // lacks it in every language.
    await expect(
      page.getByRole("grid", { name: "Tickets" }),
    ).toHaveAccessibleDescription(/^sorted by column\b.* in descending order$/);
  });
});

test.describe("with the browser in Turkish", () => {
  test.use({ locale: "tr-TR" });

  // In Turkish, i is the small letter of İ, not of I.
  test("finds the item of a menu by its first letter as in English", async ({
    page,
  }) => {
    await openTicketList(page, "tr-TR");
    await page.goto("/tickets/SNTL-1");
    await page
      .getByRole("button", { name: "Actions of SNTL-1", exact: true })
      .focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("menu", { name: "Actions of SNTL-1" });
    const ignore = menu.getByRole("menuitem", { name: "Ignore…", exact: true });
    await expect(ignore).toBeFocused();
    await page.keyboard.press("End");
    await expect(menu.getByRole("menuitem").last()).toBeFocused();

    await page.keyboard.press("i");

    await expect(ignore).toBeFocused();
  });
});

test.describe("with the browser in Arabic", () => {
  test.use({ locale: "ar-EG" });

  test("moves between the tabs with the arrow keys from left to right", async ({
    page,
  }) => {
    await openTicketList(page, "ar-EG");
    const views = page.getByRole("tablist", { name: "Views" });
    await views.getByRole("tab", { name: /^New/ }).focus();

    await page.keyboard.press("ArrowRight");

    await expect(views.getByRole("tab", { name: /^Unassigned/ })).toBeFocused();

    await page.keyboard.press("ArrowLeft");

    await expect(views.getByRole("tab", { name: /^New/ })).toBeFocused();
  });

  test("opens a popover aligned to the right end of its button, with its content from left to right", async ({
    page,
  }) => {
    await openTicketList(page, "ar-EG");
    // Once the counts have arrived, which widen the tabs and the summary, so
    // that the popover opens below Filters where it stays.
    await expectViewCounts(page);
    await expectAttentionCounts(page, true);
    const button = page.getByRole("button", { name: "Filters", exact: true });
    const buttonRight = await button.evaluate((element) =>
      Math.round(element.getBoundingClientRect().right),
    );

    await button.click();

    const filters = page.getByRole("dialog", { name: "Filters" });
    await expect(filters).toBeVisible();
    await expect
      .poll(() =>
        filters.evaluate((dialog) => {
          // The popover, which the dialog fills but for its padding.
          const popover = dialog.parentElement ?? dialog;
          return {
            direction: getComputedStyle(dialog).direction,
            right: Math.round(popover.getBoundingClientRect().right),
          };
        }),
      )
      .toEqual({ direction: "ltr", right: buttonRight });
  });
});
