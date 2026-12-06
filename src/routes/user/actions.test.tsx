import { IdCard, ShieldUser, type LucideIcon } from "lucide-react";
import { describe, expect, test } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import { render } from "vitest-browser-react";
import "../../styles.css";
import type { CurrentUserResponse } from "../../api/generated/model";
import { announcements } from "../../test-announcements";
import { errorResponse, FICTIONAL_USER, jsonResponse } from "../../test-api";
import { pointerAwayFrom } from "../../test-pointer";
import {
  areaMessage,
  backgroundBehind,
  expectFocusSettledOn,
  frames,
  later,
  mainContent,
  MESSAGE_TONES,
  nextFrames,
} from "../user-api-keys/test-support";
import {
  ADMIN,
  ANA,
  ANA_PROFILE,
  actionsButton,
  actionsMenu,
  buttonOf,
  editProfileDialog,
  editRolesDialog,
  emailField,
  entryOf,
  heading,
  itemOf,
  JOHN_PROFILE,
  leavePage,
  ME,
  openActions,
  openEditProfile,
  openEditRoles,
  OTHER_PROFILE,
  OWN_PROFILE,
  prepareEachTest,
  readEnded,
  readSignedInUserAgain,
  readsOf,
  renderApp,
  renderPage,
  roleBox,
  stubPage,
  userPath,
  type Screen,
} from "./test-support";

// Actions, the menu of the administration of a user at the end of the
// heading row of the page of a user (src/routes/user/actions.tsx;
// docs/screens/user.md, Access; Content; Actions), at the browser's default
// text size, in the light theme. Its dialogs have their own tests
// (src/routes/user/edit-profile.test.tsx;
// src/routes/user/edit-roles.test.tsx).

prepareEachTest();

const PROFILE_CHANGED = "Profile changed.";

// The colors of a secondary button in the light theme (docs/design-system.md,
// Buttons and Links): its surface fill and its border-strong boundary.
const SURFACE = "rgb(255, 255, 255)";
const BORDER_STRONG = "rgb(129, 139, 152)";

const ICONS: Record<string, LucideIcon> = {
  "Edit profile…": IdCard,
  "Edit roles…": ShieldUser,
};

// The names of the items of the menu, in their order.
function itemsOf(menu: Locator): (string | null)[] {
  return menu
    .getByRole("menuitem")
    .elements()
    .map((item) => item.textContent);
}

// The rectangle of an element on the screen.
function boxOf(locator: Locator): DOMRect {
  return locator.element().getBoundingClientRect();
}

// The vertical middle of a rectangle.
function middle(box: DOMRect): number {
  return (box.top + box.bottom) / 2;
}

// The avatar of the heading row, the first picture of the main content,
// which is hidden from assistive technologies.
function avatarOf(screen: Screen): DOMRect {
  const avatar = screen.getByRole("main").element().querySelector("svg");
  if (avatar === null) {
    throw new Error("The heading row has no avatar");
  }
  return avatar.getBoundingClientRect();
}

// Actions while a modal overlay keeps it from assistive technologies.
function hiddenActions(screen: Screen, name = "Ana Garcia") {
  return screen.getByRole("button", {
    name: `Actions of ${name}`,
    exact: true,
    includeHidden: true,
  });
}

// The signed-in user loses manage_users, and the page reads them again.
async function loseManageUsers(stub: { user: CurrentUserResponse }) {
  stub.user = FICTIONAL_USER;
  await readSignedInUserAgain();
  await readEnded(ME);
}

describe("Actions", () => {
  test("is a secondary button that shows Actions, named by the user, at the end of the heading row, 36 px high, centered on the avatar, which opens a menu of the same name", async () => {
    stubPage();
    const { screen } = await renderPage();

    const button = actionsButton(screen);
    await expect.element(button).toBeVisible();
    expect(button.element().textContent).toBe("Actions");
    await expect.element(button).toHaveAttribute("aria-haspopup", "true");
    await pointerAwayFrom(button);
    const style = getComputedStyle(button.element());
    expect([
      style.backgroundColor,
      style.borderTopWidth,
      style.borderTopColor,
    ]).toEqual([SURFACE, "1px", BORDER_STRONG]);
    expect(boxOf(button).height).toBe(36);
    expect(middle(boxOf(button))).toBeCloseTo(middle(avatarOf(screen)), 0);
    // At the end of the row, as the tabs below it end.
    const tabs = screen.getByRole("tablist", { name: "User" });
    expect(boxOf(button).right).toBeCloseTo(boxOf(tabs).right, 0);

    await button.click();

    await expect.element(actionsMenu(screen)).toBeVisible();
  });

  test("goes below the user, at the end of the row, where the row is too narrow for both, without scrolling sideways at 320 CSS pixels", async () => {
    await page.viewport(320, 640);
    stubPage();
    const { screen } = await renderPage();

    const button = actionsButton(screen);
    await expect.element(button).toBeVisible();
    expect(boxOf(button).top).toBeGreaterThanOrEqual(avatarOf(screen).bottom);
    const tabs = screen.getByRole("tablist", { name: "User" });
    expect(boxOf(button).right).toBeCloseTo(boxOf(tabs).right, 0);
    expect(boxOf(button).bottom).toBeLessThanOrEqual(boxOf(tabs).top);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  });

  test.each<[string, string, string]>([
    ["the page of another user", OTHER_PROFILE, "Ana Garcia"],
    ["the signed-in user's own page", OWN_PROFILE, "John Doe"],
  ])(
    "shows on %s to a user who holds manage_users, offering Edit profile… and Edit roles…, in this order, each with its icon",
    async (_, path, name) => {
      stubPage();
      const { screen } = await renderPage(path, name);

      const menu = await openActions(screen, name);

      expect(itemsOf(menu)).toEqual(["Edit profile…", "Edit roles…"]);
      for (const [item, Icon] of Object.entries(ICONS)) {
        const icon = await render(<Icon />);
        expect(
          itemOf(menu, item).element().querySelector("svg")?.innerHTML,
        ).toBe(icon.container.querySelector("svg")?.innerHTML);
      }
    },
  );

  test.each<[string, string, string]>([
    ["the page of another user", "/users/agarcia", "Ana Garcia"],
    ["the signed-in user's own page", "/users/jdoe/activity", "John Doe"],
  ])(
    "does not show on %s to a user without manage_users",
    async (_, path, name) => {
      stubPage({ user: FICTIONAL_USER });

      const { screen } = await renderPage(path, name);

      await nextFrames();
      expect(
        screen.getByRole("button", { name: /^Actions/ }).query(),
      ).toBeNull();
    },
  );

  test("does not show until the user arrives, with the heading User alone", async () => {
    const person = later();
    stubPage({ person: () => person.promise });
    const { screen } = await renderApp(OTHER_PROFILE);
    await expect.element(heading(screen, "User")).toBeVisible();
    await nextFrames();
    expect(screen.getByRole("button", { name: /^Actions/ }).query()).toBeNull();

    person.resolve(jsonResponse(200, { data: entryOf(ANA_PROFILE) }));

    await expect.element(actionsButton(screen)).toBeVisible();
  });
});

describe("the items", () => {
  test("open Edit profile… once the menu has closed, Email taking the focus, and the focus returns to Actions as the dialog closes on Cancel", async () => {
    stubPage();
    const { screen } = await renderPage();

    const menu = await openActions(screen);
    await itemOf(menu, "Edit profile…").click();

    const dialog = editProfileDialog(screen);
    await expect.element(emailField(dialog)).toHaveFocus();
    expect(menu.query()).toBeNull();
    await buttonOf(dialog, "Cancel").click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
  });

  test("open Edit roles… once the menu has closed, its first checkbox taking the focus, and the focus returns to Actions as Escape closes the dialog", async () => {
    stubPage();
    const { screen } = await renderPage();

    const menu = await openActions(screen);
    await itemOf(menu, "Edit roles…").click();

    const dialog = editRolesDialog(screen);
    await expect.element(roleBox(dialog, "Admin")).toHaveFocus();
    expect(menu.query()).toBeNull();
    await userEvent.keyboard("{Escape}");

    await expect.element(dialog).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
  });

  test("open their dialogs from the keyboard, the menu opening on Edit profile…", async () => {
    stubPage();
    const { screen } = await renderPage();
    actionsButton(screen).element().focus();
    await userEvent.keyboard("{Enter}");
    const menu = actionsMenu(screen);
    await expect.element(itemOf(menu, "Edit profile…")).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(itemOf(menu, "Edit roles…")).toHaveFocus();

    await userEvent.keyboard("{Enter}");

    const dialog = editRolesDialog(screen);
    await expect.element(roleBox(dialog, "Admin")).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
  });
});

describe("Actions after a read of the signed-in user", () => {
  test("keeps the menu and its items while it is open after a read of the signed-in user takes manage_users away, then goes as the menu closes, and the focus moves to the screen's heading", async () => {
    const { stub } = stubPage();
    const { screen } = await renderPage();
    const menu = await openActions(screen);

    await loseManageUsers(stub);

    await nextFrames();
    await expect.element(menu).toBeVisible();
    expect(itemsOf(menu)).toEqual(["Edit profile…", "Edit roles…"]);
    await userEvent.keyboard("{Escape}");

    await expect.element(menu).not.toBeInTheDocument();
    await expect.element(actionsButton(screen)).not.toBeInTheDocument();
    await expectFocusSettledOn(heading(screen, "Ana Garcia"));
  });

  test("opens the dialog of an item of the menu that it offered as it opened, after a read of the signed-in user took manage_users away, and goes as the dialog closes, the focus moving to the screen's heading", async () => {
    const { stub } = stubPage();
    const { screen } = await renderPage();
    const menu = await openActions(screen);
    await loseManageUsers(stub);
    await expect.element(menu).toBeVisible();

    await itemOf(menu, "Edit profile…").click();

    const dialog = editProfileDialog(screen);
    await expect.element(emailField(dialog)).toHaveFocus();
    await frames();
    expect(document.activeElement).toBe(emailField(dialog).element());
    await buttonOf(dialog, "Cancel").click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(actionsButton(screen)).not.toBeInTheDocument();
    await expectFocusSettledOn(heading(screen, "Ana Garcia"));
  });

  test.each([
    ["Edit profile…", openEditProfile, editProfileDialog],
    ["Edit roles…", openEditRoles, editRolesDialog],
  ])(
    "keeps Actions while the dialog of %s is open after a read of the signed-in user takes manage_users away, then goes as the dialog closes, and the focus moves to the screen's heading",
    async (_, open, dialogOf) => {
      const { stub } = stubPage();
      const { screen } = await renderPage();
      const dialog = await open(screen);

      await loseManageUsers(stub);

      await nextFrames();
      await expect.element(dialog).toBeVisible();
      expect(hiddenActions(screen).query()).not.toBeNull();
      await buttonOf(dialogOf(screen), "Cancel").click();

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(actionsButton(screen)).not.toBeInTheDocument();
      await expectFocusSettledOn(heading(screen, "Ana Garcia"));
    },
  );

  test("goes when a read of the signed-in user takes manage_users away while it holds the focus, and the focus moves to the screen's heading", async () => {
    const { stub } = stubPage();
    const { screen } = await renderPage();
    actionsButton(screen).element().focus();
    await expect.element(actionsButton(screen)).toHaveFocus();

    await loseManageUsers(stub);

    await expect.element(actionsButton(screen)).not.toBeInTheDocument();
    await expectFocusSettledOn(heading(screen, "Ana Garcia"));
  });

  // On the page of another user, the path of the user then leads to Profile,
  // which shows the heading row anew; on the signed-in user's own page, the
  // page stays on Activity, with the same heading row.
  test.each<[string, string, string]>([
    [
      "on the page of another user, whose path then leads to Profile",
      "/users/agarcia",
      "Ana Garcia",
    ],
    [
      "on the signed-in user's own page, which stays on Activity",
      "/users/jdoe/activity",
      "John Doe",
    ],
  ])(
    "shows once a read of the signed-in user gives them manage_users, %s",
    async (_, path, name) => {
      const { stub } = stubPage({ user: FICTIONAL_USER });
      const { screen } = await renderPage(path, name);
      await nextFrames();
      expect(
        screen.getByRole("button", { name: /^Actions/ }).query(),
      ).toBeNull();

      stub.user = ADMIN;
      await readSignedInUserAgain();

      await expect.element(actionsButton(screen, name)).toBeVisible();
    },
  );
});

// Answers Get User of Ana Garcia, once Update User (Admin) has answered,
// with the response that the test gives.
function rereadAfterChange(reread: () => Response | Promise<Response>) {
  const stubbed = stubPage();
  const { stub } = stubbed;
  const { person, update } = stub;
  let changed = false;
  stub.update = (id, body) => {
    changed = true;
    return update(id, body);
  };
  stub.person = (identifier) =>
    changed && identifier === ANA.username ? reread() : person(identifier);
  return stubbed;
}

// Saves a new email of Ana Garcia from Edit profile….
async function changeEmail(screen: Screen) {
  const dialog = await openEditProfile(screen);
  await emailField(dialog).fill("ana@example.com");
  await buttonOf(dialog, "Save").click();
  return dialog;
}

describe("the outcome of a change", () => {
  test("closes the dialog, returns the focus to Actions, and announces the outcome once the read of the user after the change arrives", async () => {
    const reread = later();
    rereadAfterChange(() => reread.promise);
    const { screen } = await renderPage();

    const dialog = await changeEmail(screen);

    await expect.element(dialog).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
    expect(announcements()).not.toContain(PROFILE_CHANGED);
    reread.resolve(
      jsonResponse(200, {
        data: entryOf({ ...ANA_PROFILE, email: "ana@example.com" }),
      }),
    );

    await expect.poll(() => announcements()).toContain(PROFILE_CHANGED);
    await expect
      .element(screen.getByText("ana@example.com", { exact: true }))
      .toBeVisible();
    // Announced, not shown as a message.
    expect(
      mainContent(screen)
        .getByText(PROFILE_CHANGED, { exact: true })
        .elements()
        .filter((element) => element.closest("output") === null),
    ).toHaveLength(0);
    expect(document.activeElement).toBe(actionsButton(screen).element());
  });

  test("shows the outcome in the message area, as a success, when the read of the user after the change fails", async () => {
    rereadAfterChange(() => errorResponse(503, "SERVICE_UNAVAILABLE"));
    const { screen } = await renderPage();

    await changeEmail(screen);

    const message = mainContent(screen).getByText(PROFILE_CHANGED, {
      exact: true,
    });
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
  });

  test("shows the outcome of a change that ends after the user left the page in the message area, naming the user, with a link to their Profile", async () => {
    const response = later();
    const { stub } = stubPage();
    stub.update = () => response.promise;
    const { router, screen } = await renderPage();
    const dialog = await changeEmail(screen);
    await expect
      .element(buttonOf(dialog, "Save"))
      .toHaveAttribute("aria-disabled", "true");

    await leavePage(router, screen);
    response.resolve(
      jsonResponse(200, { data: { ...ANA_PROFILE, email: "ana@example.com" } }),
    );

    const message = areaMessage(screen, `Ana Garcia: ${PROFILE_CHANGED}`);
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
    await expect
      .element(message.getByRole("link", { name: "Ana Garcia", exact: true }))
      .toHaveAttribute("href", OTHER_PROFILE);
  });

  test("names the signed-in user's own Profile in the message area after a change of their own profile that ends after they left the page", async () => {
    const response = later();
    const { stub } = stubPage();
    stub.update = () => response.promise;
    const { router, screen } = await renderPage(OWN_PROFILE, "John Doe");
    const dialog = await openEditProfile(screen, "John Doe");
    await emailField(dialog).fill("jdoe@example.com");
    await buttonOf(dialog, "Save").click();
    await expect
      .element(buttonOf(dialog, "Save"))
      .toHaveAttribute("aria-disabled", "true");

    await leavePage(router, screen);
    response.resolve(
      jsonResponse(200, {
        data: { ...JOHN_PROFILE, email: "jdoe@example.com" },
      }),
    );

    const message = areaMessage(screen, `John Doe: ${PROFILE_CHANGED}`);
    await expect.element(message).toBeVisible();
    await expect
      .element(message.getByRole("link", { name: "John Doe", exact: true }))
      .toHaveAttribute("href", OWN_PROFILE);
  });

  test("reads the user of the page again after a change, the read whose arrival announces the outcome", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage();
    const before = readsOf(spy, userPath(ANA.username));

    await changeEmail(screen);

    await expect.poll(() => announcements()).toContain(PROFILE_CHANGED);
    expect(readsOf(spy, userPath(ANA.username))).toBe(before + 1);
  });
});
