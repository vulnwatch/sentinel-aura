import { AxeBuilder } from "@axe-core/playwright";
import {
  test as base,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";

// The checks of every end-to-end test (docs/conventions.md, End-to-End
// Tests): a test fails on any Content Security Policy violation, on any
// uncaught exception of a page, and on any violation of the WCAG 2.2 A and AA
// rules of axe-core in its final state, under the light and the dark color
// scheme (docs/architecture.md, Static Checks and Tests; Security Headers).
// Every test imports `test` and `expect` from this module.

// The rules of WCAG 2.0, 2.1, and 2.2, levels A and AA, as axe-core tags them.
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

// A color scheme that the browser reports, which shows the theme of the same
// name unless the user chooses one (docs/behaviors.md, Preferences).
type ColorScheme = "light" | "dark";

// The violations of the WCAG rules under each color scheme, one line each.
type Violations = Record<ColorScheme, string[]>;

declare global {
  interface Window {
    // Reports a policy violation of the page to its test (pageChecks).
    reportPolicyViolation?: (violation: string) => Promise<void>;
  }
}

// The violations of the WCAG rules in the current state of the page, one line
// each.
async function violationsOf(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations.map(
    (violation) =>
      `${violation.id}: ${violation.help} (${violation.nodes
        .map((node) => String(node.target))
        .join(", ")})`,
  );
}

// The violations of the WCAG rules in the current state of the page under each
// color scheme. The page then returns to its own color scheme, so that the
// test continues, and takes its screenshots, in the theme that it shows.
//
// The emulation of a color scheme, and with it every style that depends on
// the scheme, has taken effect when emulateMedia returns. A page that applies
// its theme later, for example from a script that reacts to the change, needs
// this check to wait for it, or the check sees the other theme.
async function accessibilityViolations(page: Page): Promise<Violations> {
  const own = await page.evaluate((): ColorScheme =>
    window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light",
  );
  try {
    await page.emulateMedia({ colorScheme: "light" });
    const light = await violationsOf(page);
    await page.emulateMedia({ colorScheme: "dark" });
    const dark = await violationsOf(page);
    return { light, dark };
  } finally {
    await page.emulateMedia({ colorScheme: own });
  }
}

// Fails on any violation of the WCAG rules, under the light color scheme
// first, and names the scheme.
function expectNoViolations(violations: Violations) {
  expect(
    violations.light,
    "axe-core violations in the light color scheme",
  ).toEqual([]);
  expect(
    violations.dark,
    "axe-core violations in the dark color scheme",
  ).toEqual([]);
}

// Fails unless the current state of the page meets the WCAG rules under each
// color scheme. Every test checks its final state; a test calls this for every
// further state that it shows, such as an open dialog.
export async function expectAccessible(page: Page) {
  expectNoViolations(await accessibilityViolations(page));
}

// The published password of every user of Sentinel's example dataset
// (Sentinel docs/features/platform/example-dataset.md, Credentials).
export const DATASET_PASSWORD = "example-dataset-password";

// Fills in Sign in and submits it.
export async function submitSignIn(
  page: Page,
  username: string,
  password: string,
) {
  await page.getByRole("textbox", { name: "Username" }).fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

// The users of the dataset who hold triage_ticket, through the
// vulnerability_analyst or the restricted_analyst role, and can sign in (same
// document, Users), whose landing is the Ticket list in its New view; the
// landing of every other user is its All view (docs/screen-map.md, Landing).
const TRIAGERS = new Set(["asmith", "bwilson", "cwhite", "security-scanner"]);

// Signs in on Sign in, opened directly, as a user of the dataset, jdoe by
// default (same document, Users), and waits for the landing of the user, to
// which Sign in then leads (docs/behaviors.md, Return After Sign-in). Each
// path but Sign in and /auth/callback requires a session
// (docs/screen-map.md, Contract URLs).
export async function signIn(page: Page, username = "jdoe") {
  await page.goto("/login");
  await submitSignIn(page, username, DATASET_PASSWORD);
  await page.waitForURL(
    TRIAGERS.has(username) ? "/tickets?view=new" : "/tickets",
  );
}

// The text of a tab of the views once its count shows: its label, then the
// number, its thousands grouped (src/components/view-tabs.tsx, Count).
const COUNTED_VIEW = /\s\d[\d,]*$/;

// Waits until each view of the list that the page shows, among the tabs
// named "Views" (docs/screens/ticket-list.md, Content), shows its count. The
// counts arrive after the tabs, and each widens its tab, which moves the tabs
// and the controls after it (docs/behaviors.md, Loading;
// docs/design-system.md, Lists): a click on one of them while they arrive can
// start on it and end beside it, which cancels it. A test calls this before
// it points at the toolbar of such a list, or at what the counts can move
// (docs/conventions.md, End-to-End Tests).
export async function expectViewCounts(page: Page) {
  const views = page.getByRole("tablist", { name: "Views" }).getByRole("tab");
  await expect(views.first()).toBeVisible();
  await expect(views.filter({ hasNotText: COUNTED_VIEW })).toHaveCount(0);
}

// The text of a count of the attention summary once its number shows: the
// number, its thousands grouped, then its label (src/components/count-link.tsx).
const COUNTED_ATTENTION = /^\d[\d,]*\s/;

// How long the Bugzilla needinfo count takes at most to show as not
// available. The backend of the tests cannot reach Bugzilla (compose.yaml), so
// a read of the count that finds no outcome in Sentinel's cache waits for
// Sentinel's read of Bugzilla, which ends within its deadline of 10 s, about
// 7 s of transport retries here, or for another request's read of the same
// length; Sentinel then keeps the failure for 10 s. The UI sends the read
// again twice after a 503, 1 s and then 2 s later, so at most one of the
// three reads waits for a read of Bugzilla (Sentinel
// docs/features/integrations/bugzilla-needinfo-count.md, Bugzilla Search;
// Cache and Read Coordination; docs/behaviors.md, Retries and Unconfirmed
// Changes).
const NEEDINFO_TIMEOUT = 20_000;

// Waits until each count of the attention summary of the Ticket list
// (docs/screens/ticket-list.md, Content) shows its number, and, for a user
// who holds triage_ticket (needinfo), until the Bugzilla needinfo count shows
// as not available, the only outcome that the backend of the tests gives it;
// for any other user, checks that the summary has no such count.
// Each count is read on its own and widens its place as its number or its
// dash arrives, which moves the counts after it and, when the heading row
// wraps, what follows it, as the counts of the views do: a test calls this
// before a reference screenshot of the list, which shows the numbers, or
// before it points at what they can move (docs/conventions.md, End-to-End
// Tests).
export async function expectAttentionCounts(page: Page, needinfo: boolean) {
  const summary = page.getByRole("list", { name: "Needs attention" });
  const counts = summary.getByRole("link");
  await expect(counts.first()).toBeVisible();
  await expect(counts.filter({ hasNotText: COUNTED_ATTENTION })).toHaveCount(0);
  const item = summary
    .getByRole("listitem")
    .filter({ hasText: "Bugzilla needinfo" });
  if (needinfo) {
    // The test gets the time of the wait on top of its own.
    base.info().setTimeout(base.info().timeout + NEEDINFO_TIMEOUT);
    await expect(item).toHaveText("– Bugzilla needinfo not available", {
      timeout: NEEDINFO_TIMEOUT,
    });
  } else {
    await expect(item).toHaveCount(0);
  }
}

// The color of every mask of a reference screenshot, Playwright's default,
// which the masks that the page paints itself share (MASKS_STYLE).
const MASK_COLOR = "#FF00FF";

// The style of the regions that change from one load of the dataset to the
// next while a reference is taken: the page paints each in MASK_COLOR itself,
// in its place, so that each mask lies beneath what covers its region, such as
// a dialog with its overlay, a popover, or the compact heading of a detail
// screen (docs/design-system.md, Dialogs; Detail Screens), and is clipped
// where its container clips the region; a mask of Playwright would show above
// them all, at the box of its element (docs/conventions.md, End-to-End Tests).
// Its corners are square, as those of a mask of Playwright are. No property
// that it sets moves anything or the focus: what it hides stays visible to the
// browser, at no opacity, since the browser moves the focus away from an
// element that becomes hidden, such as the focused day of a calendar.
//
// The dates and times: the dataset computes them from the instant of its load
// (Sentinel docs/features/platform/example-dataset.md, Time Base). A date and
// time shows in a time element (src/components/date-time.tsx), at its fixed
// width (DATE_TIMES_STYLE); a date field shows a date in its parts, each a
// spinbutton of a type, day, month, or year, unless it shows its placeholder;
// and a calendar shows the current month by default, in its heading and in its
// days, which take the same room in every month.
//
// The API keys: Sentinel generates each key at random, and so its prefix
// (Sentinel docs/features/identity/api-key-management.md, Key Format and
// Visibility). The page shows both in a code element alone
// (src/routes/user-api-keys.tsx; src/routes/user-api-keys/create-dialog.tsx),
// in monospace, so each takes the same width in every run.
//
// The generated avatars: the dataset does not fix the users' ids, from which
// they are generated (same document, Users). No dataset user has a profile
// picture, which would need no mask. A generated avatar is the only picture of
// the page with the view box of 6 by 6 units that src/components/avatar.tsx
// draws it in.
const MASKS_STYLE = `
  time,
  code,
  [role="spinbutton"][data-type]:not([data-placeholder]),
  [role="application"] header h2 {
    color: transparent;
    background: ${MASK_COLOR};
    border-radius: 0;
  }
  [role="application"] div:has(> table),
  svg[viewBox="0 0 6 6"] {
    background: ${MASK_COLOR};
    border-radius: 0;
  }
  [role="application"] div:has(> table) > table,
  svg[viewBox="0 0 6 6"] > * {
    opacity: 0;
  }
`;

// The identifier of a request as Sentinel generates it, a UUIDv7 (Sentinel
// docs/api-spec.md, Request Tracing).
const REQUEST_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The identifiers of the requests that the page shows, each in the reference
// of an error (src/components/reference.tsx), which Playwright masks in the
// reference screenshots: Sentinel generates one for each request. A
// stylesheet cannot find them by their text, as MASKS_STYLE finds the dates,
// and Playwright draws each mask above everything, so a reference shows an
// identifier only where nothing covers it, such as in a dialog
// (docs/conventions.md, End-to-End Tests). Each takes the same width in every
// run, in the monospace font of a reference.
function requestIds(page: Page): Locator {
  return page.getByText(REQUEST_ID);
}

// The style of the dates while a reference is taken: each takes a fixed
// width, on one line, so that its mask, and what follows it on its line or
// in its column, does not move with the width of its text, which changes
// with the date of the run, such as 9 Nov and 10 Nov. Each width is at least
// that of the widest text of its kind in Inter with tabular figures, such as
// 28 May 2026, 23:59, about 9.9 em, 28 May 2026, 6.5 em, and 23:59, the
// time alone of a record grouped by day, about 3 em, or, for the day of
// such records, which the heading of their group names with the day of the
// week at weight 600, such as Wednesday, 30 May 2040, about 12.7 em; the
// text is transparent, so that none shows beside its mask if it were wider.
// A date and time of the API carries a time, after the T of its value; a
// date without a time does not; a time alone has no date, so no hyphen.
const DATE_TIMES_STYLE = `
  time {
    display: inline-block;
    width: 7em;
    white-space: nowrap;
    color: transparent;
  }
  time[datetime*="T"] {
    width: 10em;
  }
  time:not([datetime*="-"]) {
    width: 3.5em;
  }
  :is(h2, h3) > time:not([datetime*="T"]) {
    width: 13em;
  }
`;

// The versions that the page shows, in About Sentinel, which Playwright masks
// in the reference screenshots: they change from one release of the UI, or of
// Sentinel, to the next (docs/conventions.md, End-to-End Tests). Each is
// masked with the value of the description list that holds it, whose width
// the dialog fixes, so that its mask does not change with the width of the
// version (docs/design-system.md, Account Menu); the dialog shows above the
// rest of the page.
function versions(page: Page): Locator {
  return page
    .getByRole("dialog", { name: "About Sentinel" })
    .getByRole("definition");
}

// Runs an action while the page has the given style, and then gives the page
// back its own style, so that the test continues, and its checks run, on the
// page as the UI renders it. The style comes from a stylesheet of the CSS
// object model, which the policy allows, unlike a style element
// (docs/architecture.md, Security Headers). It comes after the stylesheets of
// the page and in no cascade layer, so it prevails over their rules.
async function withStyle<T>(
  page: Page,
  style: string,
  action: () => Promise<T>,
): Promise<T> {
  const sheet = await page.evaluateHandle((text) => {
    const added = new CSSStyleSheet();
    added.replaceSync(text);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, added];
    return added;
  }, style);
  try {
    return await action();
  } finally {
    await sheet.evaluate((added) => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
        (adopted) => adopted !== added,
      );
    });
    await sheet.dispose();
  }
}

// Runs an action while the dates of the page have their fixed widths
// (DATE_TIMES_STYLE), such as the opening of a popover that takes its place
// beside a date before a reference, and then gives the page back its own
// style.
export async function withFixedDates<T>(
  page: Page,
  action: () => Promise<T>,
): Promise<T> {
  return withStyle(page, DATE_TIMES_STYLE, action);
}

// Takes the reference screenshot of the page with the given name, and fails
// unless it matches (docs/conventions.md, End-to-End Tests). Every reference
// is taken with it, so that each masks the dates, at their fixed widths, the
// API keys, and the avatars, which change from one load of the dataset or one
// run to the next and
// which the page paints beneath what covers them (MASKS_STYLE), and the
// identifiers of the requests, which change with each request, and the
// versions, which change with each release, which Playwright masks.
export async function expectScreenshot(page: Page, name: string) {
  await withFixedDates(page, () =>
    withStyle(page, MASKS_STYLE, async () => {
      await expect(page).toHaveScreenshot(name, {
        mask: [requestIds(page), versions(page)],
        maskColor: MASK_COLOR,
      });
    }),
  );
}

export const test = base.extend<{ pageChecks: undefined }>({
  pageChecks: [
    async ({ context, page }, use, testInfo) => {
      const policyViolations: string[] = [];
      const uncaughtErrors: string[] = [];
      await context.exposeBinding(
        "reportPolicyViolation",
        (_source, violation: string) => {
          policyViolations.push(violation);
        },
      );
      // Runs in every page before its own scripts, so that it sees every
      // violation, those of Trusted Types included.
      await context.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (event) => {
          const blocked = event.blockedURI || "inline";
          const sample = event.sample ? `: ${event.sample}` : "";
          const source = event.sourceFile
            ? ` at ${event.sourceFile}:${event.lineNumber}`
            : "";
          void window.reportPolicyViolation?.(
            `${event.effectiveDirective} blocked ${blocked}${sample}${source}`,
          );
        });
      });
      context.on("weberror", (error) => {
        uncaughtErrors.push(String(error.error()));
      });

      await use(undefined);

      // The final state, unless the test failed before reaching it or its
      // page has no address: it opened none, or set its content itself.
      const accessibility: Violations =
        testInfo.status === "passed" && page.url() !== "about:blank"
          ? await accessibilityViolations(page)
          : { light: [], dark: [] };
      expect(policyViolations, "Content Security Policy violations").toEqual(
        [],
      );
      expect(uncaughtErrors, "uncaught exceptions").toEqual([]);
      expectNoViolations(accessibility);
    },
    { auto: true },
  ],
});

export { expect };
