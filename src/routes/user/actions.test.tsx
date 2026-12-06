import {
  IdCard,
  LockKeyholeOpen,
  Power,
  PowerOff,
  RectangleEllipsis,
  ShieldUser,
  type LucideIcon,
} from "lucide-react";
import { describe, expect, test } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import { render } from "vitest-browser-react";
import "../../styles.css";
import type {
  CurrentUserResponse,
  UserDirectoryData,
} from "../../api/generated/model";
import { announcements } from "../../test-announcements";
import { errorResponse, FICTIONAL_USER, jsonResponse } from "../../test-api";
import { pointerAwayFrom } from "../../test-pointer";
import { animationsIn, interactOutside } from "../ticket-overview/test-support";
import {
  areaMessage,
  backgroundBehind,
  expectFocusSettledOn,
  frames,
  later,
  mainContent,
  MESSAGE_CONFLICT,
  MESSAGE_GONE,
  MESSAGE_NOT_ACCEPTED,
  MESSAGE_TONES,
  MESSAGE_UNCONFIRMED,
  nextFrames,
} from "../user-api-keys/test-support";
import { actionsOf, REACTIVATED, UNLOCKED } from "./actions";
import {
  actionDetailResponse,
  ADMIN,
  ANA,
  ANA_PROFILE,
  actionsButton,
  actionsMenu,
  buttonOf,
  changesOf,
  deactivateConfirmation,
  editProfileDialog,
  editRolesDialog,
  emailField,
  entryOf,
  everyRead,
  heading,
  INACTIVE_ANA_PROFILE,
  itemOf,
  JOHN_PROFILE,
  leavePage,
  ME,
  newPasswordField,
  openActions,
  openDeactivate,
  openEditProfile,
  openEditRoles,
  openResetPassword,
  OTHER_PROFILE,
  OWN_PROFILE,
  prepareEachTest,
  profileResponse,
  profileTabReads,
  reactivatePath,
  readEnded,
  readsEnded,
  readSignedInUserAgain,
  readsOf,
  renderApp,
  renderPage,
  resetPasswordDialog,
  roleBox,
  stubPage,
  unlockPath,
  userPath,
  type Screen,
} from "./test-support";

// Actions, the menu of the administration of a user at the end of the
// heading row of the page of a user (src/routes/user/actions.tsx;
// docs/screens/user.md, Access; Content; Actions; States), at the browser's
// default text size, in the light theme, with Unlock and Reactivate, which
// apply at once. Its dialogs have their own tests
// (src/routes/user/edit-profile.test.tsx;
// src/routes/user/edit-roles.test.tsx;
// src/routes/user/reset-password.test.tsx;
// src/routes/user/deactivate.test.tsx).

prepareEachTest();

const PROFILE_CHANGED = "Profile changed.";
const MESSAGE_EXTERNAL_STATUS =
  "This user is external: their identity provider decides whether they're active.";
const REFERENCE = "Reference: 01890a5d-ac96-774b-bcce-b302099a8057";

// The colors of a secondary button in the light theme (docs/design-system.md,
// Buttons and Links): its surface fill and its border-strong boundary.
const SURFACE = "rgb(255, 255, 255)";
const BORDER_STRONG = "rgb(129, 139, 152)";

// The icon of each item (docs/design-system.md, Icons by Need).
const ICONS: Record<string, LucideIcon> = {
  "Edit profile…": IdCard,
  "Edit roles…": ShieldUser,
  "Reset password…": RectangleEllipsis,
  Unlock: LockKeyholeOpen,
  "Deactivate…": PowerOff,
  Reactivate: Power,
};

// The groups of items that the menu offers to an active user other than the
// signed-in user, to the signed-in user, and to an inactive user.
const OF_ACTIVE_USER = [
  ["Edit profile…", "Edit roles…"],
  ["Reset password…", "Unlock"],
  ["Deactivate…"],
];
const OF_SIGNED_IN_USER = [
  ["Edit profile…", "Edit roles…"],
  ["Reset password…", "Unlock"],
];
const OF_INACTIVE_USER = [
  ["Edit profile…", "Edit roles…"],
  ["Reset password…"],
  ["Reactivate"],
];

// The names of the items of the menu, in their order.
function itemsOf(menu: Locator): (string | null)[] {
  return menu
    .getByRole("menuitem")
    .elements()
    .map((item) => item.textContent);
}

// The names of the items of the menu in their groups, which the lines of the
// menu separate, in their order.
function groupsOf(menu: Locator): string[][] {
  const separators = menu.getByRole("separator").elements();
  const groups: string[][] = [];
  for (const item of menu.getByRole("menuitem").elements()) {
    const before = separators.filter(
      (separator) =>
        (separator.compareDocumentPosition(item) &
          Node.DOCUMENT_POSITION_FOLLOWING) !==
        0,
    ).length;
    groups[before] = [...(groups[before] ?? []), item.textContent ?? ""];
  }
  return groups;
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

  test.each<[string, string, string, boolean, string[][]]>([
    [
      "the page of another user who is active, offering Deactivate…",
      OTHER_PROFILE,
      "Ana Garcia",
      true,
      OF_ACTIVE_USER,
    ],
    [
      "the signed-in user's own page, offering Unlock but not Deactivate…",
      OWN_PROFILE,
      "John Doe",
      true,
      OF_SIGNED_IN_USER,
    ],
    [
      "the page of an inactive user, offering Reset password… and Reactivate, but neither Unlock nor Deactivate…",
      OTHER_PROFILE,
      "Ana Garcia",
      false,
      OF_INACTIVE_USER,
    ],
  ])(
    "shows on %s to a user who holds manage_users, its items in their order and their groups, apart by lines, each with its icon",
    async (_, path, name, active, groups) => {
      stubPage({
        profiles: [JOHN_PROFILE, active ? ANA_PROFILE : INACTIVE_ANA_PROFILE],
      });
      const { screen } = await renderPage(path, name);

      const menu = await openActions(screen, name);

      expect(itemsOf(menu)).toEqual(groups.flat());
      expect(groupsOf(menu)).toEqual(groups);
      expect(menu.getByRole("separator").elements()).toHaveLength(
        groups.length - 1,
      );
      for (const item of groups.flat()) {
        const Icon = ICONS[item];
        if (Icon === undefined) {
          throw new Error(`No icon for ${item}`);
        }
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

  test("open Reset password… once the menu has closed, New password taking the focus, and the focus returns to Actions as the dialog closes on Cancel", async () => {
    stubPage();
    const { screen } = await renderPage();

    const menu = await openActions(screen);
    await itemOf(menu, "Reset password…").click();

    const dialog = resetPasswordDialog(screen);
    await expect.element(newPasswordField(dialog)).toHaveFocus();
    expect(menu.query()).toBeNull();
    await buttonOf(dialog, "Cancel").click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
  });

  test("open Deactivate… once the menu has closed, its Cancel taking the focus, and the focus returns to Actions as Escape closes the confirmation", async () => {
    stubPage();
    const { screen } = await renderPage();

    const menu = await openActions(screen);
    await itemOf(menu, "Deactivate…").click();

    const confirmation = deactivateConfirmation(screen);
    await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();
    expect(menu.query()).toBeNull();
    await userEvent.keyboard("{Escape}");

    await expect.element(confirmation).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
  });

  test("move from one group to the next with the arrow keys, past the lines between them", async () => {
    stubPage();
    const { screen } = await renderPage();
    actionsButton(screen).element().focus();
    await userEvent.keyboard("{Enter}");
    const menu = actionsMenu(screen);
    await expect.element(itemOf(menu, "Edit profile…")).toHaveFocus();

    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    await expect.element(itemOf(menu, "Reset password…")).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    await expect.element(itemOf(menu, "Deactivate…")).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expect
      .element(buttonOf(deactivateConfirmation(screen), "Cancel"))
      .toHaveFocus();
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
    expect(itemsOf(menu)).toEqual(OF_ACTIVE_USER.flat());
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
    ["Reset password…", openResetPassword, resetPasswordDialog],
    ["Deactivate…", openDeactivate, deactivateConfirmation],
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

  test.each([
    ["Unlock", "Unlocking.", ANA_PROFILE],
    ["Reactivate", "Reactivating.", INACTIVE_ANA_PROFILE],
  ])(
    "keeps the menu busy while %s is in progress after a read of the signed-in user takes manage_users away, then goes once Sentinel answers, and the focus moves to the screen's heading",
    async (name, busy, profile) => {
      const response = later();
      const { stub } = stubPage({ profiles: [JOHN_PROFILE, profile] });
      stub.unlock = () => response.promise;
      stub.reactivate = () => response.promise;
      const { screen } = await renderPage();
      const menu = await openActions(screen);
      await itemOf(menu, name).click();
      await expect
        .element(itemOf(menu, name))
        .toHaveAccessibleDescription(busy);

      await loseManageUsers(stub);

      await nextFrames();
      await expect
        .element(itemOf(menu, name))
        .toHaveAccessibleDescription(busy);
      response.resolve(
        name === "Unlock"
          ? actionDetailResponse()
          : profileResponse(ANA_PROFILE),
      );

      await expect.element(menu).not.toBeInTheDocument();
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

// The outcomes of Unlock and Reactivate (docs/screens/user.md, Actions).
const UNLOCKED_TEXT =
  "Account unlocked. If failed sign-ins had locked it, it can sign in again now.";
const REACTIVATED_TEXT =
  "Account reactivated. Its revoked API keys stay revoked, and its unassigned Tickets stay unassigned.";

// The message area, and a text that it shows, such as the message of a
// failure, followed by its reference.
function messageArea(screen: Screen) {
  return screen.getByRole("region", { name: "Messages", exact: true });
}

function areaText(screen: Screen, text: string) {
  return messageArea(screen).getByText(text, { exact: true });
}

// The failures of Unlock or Reactivate that neither handles specifically, as
// the message area shows them: the response, its message, its tone, and
// whether it shows its reference.
type AreaFailure = [
  string,
  () => Response | Promise<Response>,
  string,
  keyof typeof MESSAGE_TONES,
  boolean,
];

const UNHANDLED_FAILURES: AreaFailure[] = [
  [
    "404 USER_NOT_FOUND, as an error",
    () => errorResponse(404, "USER_NOT_FOUND"),
    MESSAGE_GONE,
    "danger",
    false,
  ],
  [
    "a 409 with a code that the pinned contract does not list, as an error",
    () => errorResponse(409, "FICTIONAL_CODE"),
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
  [
    "a 503, as a warning with its reference",
    () => errorResponse(503, "SERVICE_UNAVAILABLE"),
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
];

// Checks the failure that the message area shows, in its tone, with or
// without its reference.
async function expectAreaFailure(
  screen: Screen,
  message: string,
  tone: keyof typeof MESSAGE_TONES,
  referenced: boolean,
) {
  const shown = areaText(screen, message);
  await expect.element(shown).toBeVisible();
  expect(backgroundBehind(shown.element())).toBe(MESSAGE_TONES[tone]);
  if (referenced) {
    await expect.element(areaText(screen, REFERENCE)).toBeVisible();
  } else {
    expect(
      messageArea(screen)
        .getByText(/^Reference:/)
        .query(),
    ).toBeNull();
  }
}

describe("Unlock", () => {
  test("applies at once, its item busy and the others unavailable while the menu stays open, then closes the menu, returns the focus to Actions, and shows the outcome in the message area at once, as a message that goes on its own, reading nothing again", async () => {
    const response = later();
    const { spy, stub } = stubPage();
    stub.unlock = () => response.promise;
    const { screen } = await renderPage();
    const menu = await openActions(screen);
    await readsEnded();
    const reads = everyRead(spy);
    const item = itemOf(menu, "Unlock");

    await item.click();

    await expect.element(item).toHaveAccessibleDescription("Unlocking.");
    expect(animationsIn(item.element())).toEqual(["spin"]);
    for (const other of [
      "Edit profile…",
      "Edit roles…",
      "Reset password…",
      "Deactivate…",
    ]) {
      await expect
        .element(itemOf(menu, other))
        .toHaveAttribute("aria-disabled", "true");
    }
    expect(changesOf(spy)).toEqual([`POST ${unlockPath(ANA.id)}`]);
    await userEvent.keyboard("{Escape}");
    interactOutside();
    await nextFrames();
    await expect.element(menu).toBeVisible();
    await item.click();
    await nextFrames();
    expect(changesOf(spy)).toHaveLength(1);

    response.resolve(actionDetailResponse());

    await expect.element(menu).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
    const message = areaMessage(screen, UNLOCKED_TEXT);
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
    // The line of the time left of a message that goes on its own
    // (docs/behaviors.md, Outcome of a Change; docs/design-system.md,
    // Messages).
    await expect
      .poll(() => animationsIn(message.element()))
      .toContain("countdown");
    expect(UNLOCKED).toBe(UNLOCKED_TEXT);
    // Once the frames in which a read that the change sent would have been
    // sent.
    await nextFrames();
    expect(everyRead(spy)).toBe(reads);
  });

  test("unlocks the signed-in user's own account on their own page", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage(OWN_PROFILE, "John Doe");
    const menu = await openActions(screen, "John Doe");

    await itemOf(menu, "Unlock").click();

    await expect.element(areaMessage(screen, UNLOCKED_TEXT)).toBeVisible();
    expect(changesOf(spy)).toEqual([`POST ${unlockPath(JOHN_PROFILE.id)}`]);
  });

  test.each<AreaFailure>([
    [
      "409 USER_EXTERNAL_STATUS_READONLY, which Unlock does not handle specifically, by its status, as an error",
      () => errorResponse(409, "USER_EXTERNAL_STATUS_READONLY"),
      MESSAGE_CONFLICT,
      "danger",
      false,
    ],
    ...UNHANDLED_FAILURES,
  ])(
    "shows %s in the message area, closes the menu, returns the focus to Actions, and reads nothing again",
    async (_, failure, message, tone, referenced) => {
      const { spy, stub } = stubPage();
      stub.unlock = failure;
      const { screen } = await renderPage();
      const menu = await openActions(screen);
      await readsEnded();
      const reads = everyRead(spy);

      await itemOf(menu, "Unlock").click();

      await expectAreaFailure(screen, message, tone, referenced);
      await expect.element(menu).not.toBeInTheDocument();
      await expectFocusSettledOn(actionsButton(screen));
      expect(areaMessage(screen, UNLOCKED_TEXT).query()).toBeNull();
      expect(everyRead(spy)).toBe(reads);
    },
  );

  test.each<[string, () => Response, string, keyof typeof MESSAGE_TONES]>([
    ["the outcome", actionDetailResponse, UNLOCKED_TEXT, "success"],
    [
      "404 USER_NOT_FOUND, as an error",
      () => errorResponse(404, "USER_NOT_FOUND"),
      MESSAGE_GONE,
      "danger",
    ],
    [
      "a 503, as a warning",
      () => errorResponse(503, "SERVICE_UNAVAILABLE"),
      MESSAGE_UNCONFIRMED,
      "warning",
    ],
  ])(
    "shows %s of an Unlock that ends after the user left the page in the message area, once, naming the user, with a link to their Profile",
    async (_, answer, message, tone) => {
      const response = later();
      const { stub } = stubPage();
      stub.unlock = () => response.promise;
      const { router, screen } = await renderPage();
      const menu = await openActions(screen);
      await itemOf(menu, "Unlock").click();
      await expect
        .element(itemOf(menu, "Unlock"))
        .toHaveAccessibleDescription("Unlocking.");

      await leavePage(router, screen);
      response.resolve(answer());

      const shown = areaText(screen, `Ana Garcia: ${message}`);
      await expect.element(shown).toBeVisible();
      expect(backgroundBehind(shown.element())).toBe(MESSAGE_TONES[tone]);
      await expect
        .element(
          messageArea(screen).getByRole("link", {
            name: "Ana Garcia",
            exact: true,
          }),
        )
        .toHaveAttribute("href", OTHER_PROFILE);
      // Once: the page that the user left shows no message of its own.
      await nextFrames();
      expect(messageArea(screen).getByRole("group").elements()).toHaveLength(1);
    },
  );
});

// Answers for Ana Garcia, inactive, Reactivate User with the response that
// the test gives, by default as Sentinel does, and Get User of Ana Garcia,
// once Reactivate User has answered, with the response that the test gives,
// by default from her profile.
function reactivating(
  answer?: () => Response | Promise<Response>,
  reread?: () => Response | Promise<Response>,
) {
  const stubbed = stubPage({ profiles: [JOHN_PROFILE, INACTIVE_ANA_PROFILE] });
  const { stub } = stubbed;
  const { person, reactivate } = stub;
  let changed = false;
  stub.reactivate = (id) => {
    changed = true;
    return answer === undefined ? reactivate(id) : answer();
  };
  stub.person = (identifier) =>
    changed && identifier === ANA.username && reread !== undefined
      ? reread()
      : person(identifier);
  return stubbed;
}

describe("Reactivate", () => {
  test("applies at once, its item busy and the others unavailable while the menu stays open, then closes the menu, returns the focus to Actions, and shows the outcome in the message area once the read of the user after it arrives", async () => {
    const response = later();
    const reread = later();
    const { spy } = reactivating(
      () => response.promise,
      () => reread.promise,
    );
    const { screen } = await renderPage();
    const menu = await openActions(screen);
    await readsEnded();
    const reads = readsOf(spy, userPath(ANA.username));
    const item = itemOf(menu, "Reactivate");

    await item.click();

    await expect.element(item).toHaveAccessibleDescription("Reactivating.");
    expect(animationsIn(item.element())).toEqual(["spin"]);
    for (const other of ["Edit profile…", "Edit roles…", "Reset password…"]) {
      await expect
        .element(itemOf(menu, other))
        .toHaveAttribute("aria-disabled", "true");
    }
    expect(changesOf(spy)).toEqual([`POST ${reactivatePath(ANA.id)}`]);
    await userEvent.keyboard("{Escape}");
    interactOutside();
    await nextFrames();
    await expect.element(menu).toBeVisible();
    await item.click();
    await nextFrames();
    expect(changesOf(spy)).toHaveLength(1);

    response.resolve(profileResponse(ANA_PROFILE));

    await expect.element(menu).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
    await expect
      .poll(() => readsOf(spy, userPath(ANA.username)))
      .toBe(reads + 1);
    await nextFrames();
    expect(messageArea(screen).query()).toBeNull();
    reread.resolve(jsonResponse(200, { data: entryOf(ANA_PROFILE) }));

    const message = areaMessage(screen, REACTIVATED_TEXT);
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
    expect(REACTIVATED).toBe(REACTIVATED_TEXT);
    expect(document.activeElement).toBe(actionsButton(screen).element());
    const again = await openActions(screen);
    expect(groupsOf(again)).toEqual(OF_ACTIVE_USER);
  });

  test("shows the outcome in the message area when the read of the user after it fails", async () => {
    reactivating(undefined, () => errorResponse(503, "SERVICE_UNAVAILABLE"));
    const { screen } = await renderPage();
    const menu = await openActions(screen);

    await itemOf(menu, "Reactivate").click();

    const message = areaMessage(screen, REACTIVATED_TEXT);
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
  });

  test.each<[string, (() => Response) | undefined, string]>([
    ["that Sentinel confirms", undefined, REACTIVATED_TEXT],
    [
      "that fails",
      () => errorResponse(503, "SERVICE_UNAVAILABLE"),
      MESSAGE_UNCONFIRMED,
    ],
  ])(
    "%s reads again what the page shows: the signed-in user, the user, and their complete profile",
    async (_, answer, message) => {
      const { spy } = reactivating(answer);
      const { screen } = await renderPage();
      const menu = await openActions(screen);
      await readsEnded();
      const before = profileTabReads(spy, INACTIVE_ANA_PROFILE);

      await itemOf(menu, "Reactivate").click();

      await expect.element(areaText(screen, message)).toBeVisible();
      const after = {
        me: before.me + 1,
        user: before.user + 1,
        profile: before.profile + 1,
      };
      await expect
        .poll(() => profileTabReads(spy, INACTIVE_ANA_PROFILE))
        .toEqual(after);
      await readsEnded();
      expect(profileTabReads(spy, INACTIVE_ANA_PROFILE)).toEqual(after);
    },
  );

  test.each<AreaFailure>([
    [
      "409 USER_EXTERNAL_STATUS_READONLY, which says that the identity provider decides whether the user is active, as an error",
      () => errorResponse(409, "USER_EXTERNAL_STATUS_READONLY"),
      MESSAGE_EXTERNAL_STATUS,
      "danger",
      false,
    ],
    [
      "USER_EXTERNAL_STATUS_READONLY with another status, by its status, as an error",
      () => errorResponse(422, "USER_EXTERNAL_STATUS_READONLY"),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "409 USER_SELF_DEACTIVATION, which Reactivate does not handle specifically, by its status, as an error",
      () => errorResponse(409, "USER_SELF_DEACTIVATION"),
      MESSAGE_CONFLICT,
      "danger",
      false,
    ],
    ...UNHANDLED_FAILURES,
  ])(
    "shows %s in the message area, closes the menu, and returns the focus to Actions",
    async (_, failure, message, tone, referenced) => {
      reactivating(failure);
      const { screen } = await renderPage();
      const menu = await openActions(screen);

      await itemOf(menu, "Reactivate").click();

      await expectAreaFailure(screen, message, tone, referenced);
      await expect.element(menu).not.toBeInTheDocument();
      await expectFocusSettledOn(actionsButton(screen));
      expect(areaMessage(screen, REACTIVATED_TEXT).query()).toBeNull();
    },
  );

  test.each<[string, () => Response, string, keyof typeof MESSAGE_TONES]>([
    [
      "the outcome",
      () => profileResponse(ANA_PROFILE),
      REACTIVATED_TEXT,
      "success",
    ],
    [
      "409 USER_EXTERNAL_STATUS_READONLY, as an error",
      () => errorResponse(409, "USER_EXTERNAL_STATUS_READONLY"),
      MESSAGE_EXTERNAL_STATUS,
      "danger",
    ],
    [
      "a 503, as a warning",
      () => errorResponse(503, "SERVICE_UNAVAILABLE"),
      MESSAGE_UNCONFIRMED,
      "warning",
    ],
  ])(
    "shows %s of a Reactivate that ends after the user left the page in the message area, once, naming the user, with a link to their Profile",
    async (_, answer, message, tone) => {
      const response = later();
      reactivating(() => response.promise);
      const { router, screen } = await renderPage();
      const menu = await openActions(screen);
      await itemOf(menu, "Reactivate").click();
      await expect
        .element(itemOf(menu, "Reactivate"))
        .toHaveAccessibleDescription("Reactivating.");

      await leavePage(router, screen);
      response.resolve(answer());

      const shown = areaText(screen, `Ana Garcia: ${message}`);
      await expect.element(shown).toBeVisible();
      expect(backgroundBehind(shown.element())).toBe(MESSAGE_TONES[tone]);
      await expect
        .element(
          messageArea(screen).getByRole("link", {
            name: "Ana Garcia",
            exact: true,
          }),
        )
        .toHaveAttribute("href", OTHER_PROFILE);
      // Once: the page that the user left shows no message of its own.
      await nextFrames();
      expect(messageArea(screen).getByRole("group").elements()).toHaveLength(1);
    },
  );
});

describe("actionsOf", () => {
  test.each<[string, boolean, boolean, string[]]>([
    [
      "an active user other than the signed-in user, with Unlock and Deactivate…",
      true,
      false,
      ["edit-profile", "edit-roles", "reset-password", "unlock", "deactivate"],
    ],
    [
      "the signed-in user, with Unlock, but not Deactivate…",
      true,
      true,
      ["edit-profile", "edit-roles", "reset-password", "unlock"],
    ],
    [
      "an inactive user, with Reactivate, but neither Unlock nor Deactivate…",
      false,
      false,
      ["edit-profile", "edit-roles", "reset-password", "reactivate"],
    ],
    [
      "an inactive user also as the signed-in user, with Reactivate",
      false,
      true,
      ["edit-profile", "edit-roles", "reset-password", "reactivate"],
    ],
  ])(
    "offers to %s the edits and Reset password…, in the order of the menu",
    (_, active, own, actions) => {
      const user: UserDirectoryData = { ...ANA, active };

      expect(actionsOf(user, own)).toEqual(actions);
    },
  );
});
