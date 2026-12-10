import { describe, expect, test } from "vitest";
import { userEvent, type Locator } from "vitest/browser";
import "../../styles.css";
import type {
  RoleValue,
  UserData,
  UserRoleAssignmentData,
} from "../../api/generated/model";
import { announcements, answerClosing } from "../../test-announcements";
import { errorResponse, validationError } from "../../test-api";
import { nextFrames } from "../../test-frames";
import {
  backgroundBehind,
  expectAnnounced,
  expectFocusSettledOn,
  later,
  mainContent,
  MESSAGE_CONFLICT,
  MESSAGE_FORBIDDEN,
  MESSAGE_GONE,
  MESSAGE_NOT_ACCEPTED,
  MESSAGE_TONES,
  MESSAGE_UNCONFIRMED,
  press,
  readText,
} from "../user-api-keys/test-support";
import {
  isChecked,
  manualRoles,
  removalConfirmation,
  ROLES,
  rolesBody,
} from "./edit-roles";
import {
  actionsButton,
  ALICE,
  ANA,
  ANA_PROFILE,
  assignment,
  bodiesTo,
  buttonOf,
  changesOf,
  discardDialog,
  editRolesDialog,
  heading,
  itemOf,
  JOHN_PROFILE,
  leavePage,
  MANUAL,
  openActions,
  openEditRoles,
  OTHER_PROFILE,
  OWN_PROFILE,
  prepareEachTest,
  profileOf,
  profilePath,
  profileResponse,
  profileTabReads,
  readsEnded,
  readsOf,
  renderPage,
  returnToForeground,
  roleBox,
  rolesPath,
  stubPage,
  toggle,
  unlistedProfileResponse,
  userPath,
  type Screen,
} from "./test-support";

// Edit roles…, the dialog that Actions opens in the heading row of the page
// of a user (src/routes/user/edit-roles.tsx; docs/screens/user.md, Actions;
// States), at the browser's default text size, in the light theme. What
// Actions does around it has the tests of src/routes/user/actions.test.tsx.

prepareEachTest();

// What each role gives, the meaning of its checkbox (docs/screens/user.md,
// Actions).
const ADMIN_MEANING =
  "Manages users, settings, and fetchers, sets any track to Fixed, and sees every Ticket, confidential included. Other Ticket work needs an analyst role.";
const RESTRICTED_MEANING =
  "Works on the Tickets that aren't confidential. A person who holds it can be their assignee.";
const ANALYST_MEANING =
  "Works on every Ticket and manages confidentiality. A person who holds it can be the assignee of every Ticket.";

// The consequence of the removal of roles of Ana Garcia.
const LOSES_ONE =
  "Ana Garcia loses what the role gives at once, and Sentinel unassigns Ana Garcia from the Tickets in New, Analysis, and Analyzed that they can no longer be the assignee of.";
const LOSES_SEVERAL =
  "Ana Garcia loses what the roles give at once, and Sentinel unassigns Ana Garcia from the Tickets in New, Analysis, and Analyzed that they can no longer be the assignee of.";

const MESSAGE_SELF_REMOVAL =
  "You can't remove your own Admin role while no other origin grants it to you. Another administrator can remove it.";
const MESSAGE_UNAVAILABLE =
  "Sentinel isn't available right now. Try again later.";
const ROLES_CHANGED = "Roles changed.";
const REFERENCE = "Reference: 01890a5d-ac96-774b-bcce-b302099a8057";

// The danger fill of a danger button in the light theme.
const DANGER = "rgb(207, 34, 46)";

// Set User Roles of Ana Garcia and of John Doe.
const ANA_ROLES = rolesPath(ANA.id);
const JOHN_ROLES = rolesPath(JOHN_PROFILE.id);

// The bodies of the requests of Set User Roles of Ana Garcia.
function changes(spy: ReturnType<typeof stubPage>["spy"]): unknown[] {
  return bodiesTo(spy, "POST", ANA_ROLES);
}

// Answers for Ana Garcia with the roles.
function showingRoles(roles: UserRoleAssignmentData[]) {
  return stubPage({
    profiles: [JOHN_PROFILE, profileOf(ANA, { roles })],
  });
}

// Ana Garcia holds Admin and Vulnerability analyst from an administrator.
const ADMIN_AND_ANALYST = [
  assignment("admin", MANUAL, ALICE),
  assignment("vulnerability_analyst", MANUAL, ALICE),
];

function rolesGroup(dialog: Locator) {
  return dialog.getByRole("group", { name: "Roles", exact: true });
}

// The names of the checkboxes of the dialog, in their order, each with
// whether it is checked.
function boxesOf(dialog: Locator): [string, boolean][] {
  return rolesGroup(dialog)
    .getByRole("checkbox")
    .elements()
    .map((box) => [
      box.closest("label")?.textContent ?? "",
      box instanceof HTMLInputElement && box.checked,
    ]);
}

function confirmationOf(screen: Screen, title: string) {
  return screen.getByRole("dialog", { name: title, exact: true });
}

// The panel of Profile behind the dialogs, which keep it from assistive
// technologies.
function panelBehind(screen: Screen) {
  return screen.getByRole("tabpanel", {
    name: "Profile",
    exact: true,
    includeHidden: true,
  });
}

// The roles of the rows of the table of Profile behind the dialogs, in their
// order.
function rolesBehind(screen: Screen): string[] {
  return panelBehind(screen)
    .getByRole("rowheader", { includeHidden: true })
    .elements()
    .map((cell) => readText(cell));
}

// Opens Edit roles… from Actions without waiting for its form.
async function openWithoutForm(screen: Screen) {
  const menu = await openActions(screen);
  await itemOf(menu, "Edit roles…").click();
  const dialog = editRolesDialog(screen);
  await expect.element(dialog).toBeVisible();
  return dialog;
}

// Saves, and confirms the removal that the confirmation of the title asks
// for.
async function saveAndConfirm(
  screen: Screen,
  dialog: Locator,
  title: string,
  action = "Remove role",
) {
  await buttonOf(dialog, "Save").click();
  const confirmation = confirmationOf(screen, title);
  await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();
  await buttonOf(confirmation, action).click();
  return confirmation;
}

describe("the dialog", () => {
  test("shows a checkbox for each role in the order of the pinned contract, in a group named Roles, each with what it gives, checked for a role that the user holds from an administrator, then Cancel and Save, 488 px wide", async () => {
    stubPage();
    const { screen } = await renderPage();

    const dialog = await openEditRoles(screen);

    expect(boxesOf(dialog)).toEqual([
      ["Admin", false],
      ["Restricted analyst", false],
      ["Vulnerability analyst", true],
    ]);
    await expect
      .element(roleBox(dialog, "Admin"))
      .toHaveAccessibleDescription(ADMIN_MEANING);
    await expect
      .element(roleBox(dialog, "Restricted analyst"))
      .toHaveAccessibleDescription(RESTRICTED_MEANING);
    await expect
      .element(roleBox(dialog, "Vulnerability analyst"))
      .toHaveAccessibleDescription(ANALYST_MEANING);
    expect(
      dialog
        .getByRole("button")
        .elements()
        .map((button) => readText(button)),
    ).toEqual(["Cancel", "Save"]);
    expect(dialog.element().getBoundingClientRect().width).toBe(488);
  });

  test("shows a role that the user holds only through external groups unchecked, with what the role gives alone as its meaning, and sends it as add once checked, without a confirmation", async () => {
    const { spy } = showingRoles([
      assignment("admin", "Admins"),
      assignment("admin", "SecurityTeam"),
      assignment("vulnerability_analyst", MANUAL, ALICE),
    ]);
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    expect(boxesOf(dialog)).toEqual([
      ["Admin", false],
      ["Restricted analyst", false],
      ["Vulnerability analyst", true],
    ]);
    await expect
      .element(roleBox(dialog, "Admin"))
      .toHaveAccessibleDescription(ADMIN_MEANING);

    await toggle(dialog, "Admin");
    await buttonOf(dialog, "Save").click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(changes(spy)).toEqual([{ add: ["admin"], remove: [] }]);
  });

  test("shows a role that the user holds both from an administrator and through an external group checked, with what the role gives alone as its meaning, and sends it as remove once unchecked, after a confirmation that names no external group", async () => {
    const { spy } = showingRoles([
      assignment("restricted_analyst", MANUAL, ALICE),
      assignment("restricted_analyst", "Auditors"),
    ]);
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    expect(boxesOf(dialog)).toEqual([
      ["Admin", false],
      ["Restricted analyst", true],
      ["Vulnerability analyst", false],
    ]);
    await expect
      .element(roleBox(dialog, "Restricted analyst"))
      .toHaveAccessibleDescription(RESTRICTED_MEANING);

    await toggle(dialog, "Restricted analyst");
    await buttonOf(dialog, "Save").click();

    const confirmation = confirmationOf(
      screen,
      "Remove the role Restricted analyst from Ana Garcia?",
    );
    await expect
      .element(confirmation.getByText(LOSES_ONE, { exact: true }))
      .toBeVisible();
    await buttonOf(confirmation, "Remove role").click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(changes(spy)).toEqual([{ add: [], remove: ["restricted_analyst"] }]);
  });

  test("reads the complete profile as it opens on another tab, holding the focus itself, with the loading indicator in place of the form and Save disabled until it arrives, then the form, whose first checkbox takes the focus", async () => {
    const profile = later();
    const { spy, stub } = stubPage();
    stub.profile = () => profile.promise;
    const { screen } = await renderPage("/users/agarcia/api-keys");
    expect(readsOf(spy, profilePath(ANA.id))).toBe(0);

    const dialog = await openWithoutForm(screen);

    await expect
      .element(dialog.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    await expect.element(buttonOf(dialog, "Save")).toBeDisabled();
    expect(dialog.getByRole("checkbox").elements()).toHaveLength(0);
    // Cancel, its one enabled button, does not take the focus.
    await expectFocusSettledOn(dialog);
    expect(readsOf(spy, profilePath(ANA.id))).toBe(1);

    profile.resolve(profileResponse(ANA_PROFILE));

    await expect.element(roleBox(dialog, "Admin")).toHaveFocus();
    await expect.element(buttonOf(dialog, "Save")).toBeEnabled();
    expect(dialog.getByRole("progressbar").elements()).toHaveLength(0);
  });

  test("shares the read of Profile, showing its form at once while it reads the profile again as it opens", async () => {
    const { spy, stub } = stubPage();
    const { screen } = await renderPage();
    await expect
      .element(screen.getByRole("region", { name: "Roles", exact: true }))
      .toBeVisible();
    await readsEnded();
    const reads = readsOf(spy, profilePath(ANA.id));
    const reread = later();
    stub.profile = () => reread.promise;

    const dialog = await openEditRoles(screen);

    expect(boxesOf(dialog)).toEqual([
      ["Admin", false],
      ["Restricted analyst", false],
      ["Vulnerability analyst", true],
    ]);
    await expect.poll(() => readsOf(spy, profilePath(ANA.id))).toBe(reads + 1);
    reread.resolve(profileResponse(ANA_PROFILE));
  });

  test("shows the failure of the read in place of the form, with Save disabled, and closes on Cancel", async () => {
    const { stub } = stubPage();
    stub.profile = () => errorResponse(404, "USER_NOT_FOUND");
    const { screen } = await renderPage("/users/agarcia/api-keys");

    const dialog = await openWithoutForm(screen);

    await expect
      .element(dialog.getByText(MESSAGE_GONE, { exact: true }))
      .toBeVisible();
    await expect.element(buttonOf(dialog, "Save")).toBeDisabled();
    expect(dialog.getByRole("checkbox").elements()).toHaveLength(0);
    await buttonOf(dialog, "Cancel").click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(discardDialog(screen).query()).toBeNull();
  });

  test("shows what a later read of the profile says in a checkbox that the user did not change, keeps the user's choice in one that they changed, and Save sends only what still differs", async () => {
    const { spy, stub } = stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    await toggle(dialog, "Admin");
    await toggle(dialog, "Vulnerability analyst");
    // Another administrator gives Ana Garcia Admin and Restricted analyst
    // meanwhile.
    stub.profiles = [
      JOHN_PROFILE,
      profileOf(ANA, {
        roles: [
          assignment("admin", MANUAL, ALICE),
          assignment("restricted_analyst", MANUAL, ALICE),
          assignment("vulnerability_analyst", MANUAL, ALICE),
        ],
      }),
    ];

    await returnToForeground();

    await expect.element(roleBox(dialog, "Restricted analyst")).toBeChecked();
    expect(boxesOf(dialog)).toEqual([
      ["Admin", true],
      ["Restricted analyst", true],
      ["Vulnerability analyst", false],
    ]);
    // Admin, which the read shows as the user chose it, is no longer added:
    // the confirmation names no role that Save adds.
    await buttonOf(dialog, "Save").click();
    const confirmation = confirmationOf(
      screen,
      "Remove the role Vulnerability analyst from Ana Garcia?",
    );
    await expect
      .element(confirmation.getByText(LOSES_ONE, { exact: true }))
      .toBeVisible();
    await buttonOf(confirmation, "Remove role").click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(changes(spy)).toEqual([
      { add: [], remove: ["vulnerability_analyst"] },
    ]);
  });

  test("closes without a request on Save once a later read of the profile shows what the user chose", async () => {
    const { spy, stub } = stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    await toggle(dialog, "Admin");
    // Another administrator gives Ana Garcia Admin and takes Vulnerability
    // analyst away meanwhile.
    stub.profiles = [
      JOHN_PROFILE,
      profileOf(ANA, { roles: [assignment("admin", MANUAL, ALICE)] }),
    ];

    await returnToForeground();

    await expect
      .element(roleBox(dialog, "Vulnerability analyst"))
      .not.toBeChecked();
    expect(boxesOf(dialog)).toEqual([
      ["Admin", true],
      ["Restricted analyst", false],
      ["Vulnerability analyst", false],
    ]);
    await buttonOf(dialog, "Save").click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(discardDialog(screen).query()).toBeNull();
    expect(changesOf(spy)).toEqual([]);
    await expectFocusSettledOn(actionsButton(screen));
  });

  test.each<[string, () => Response, string]>([
    [
      "a 503, after its retries",
      () => errorResponse(503, "SERVICE_UNAVAILABLE"),
      `This couldn't be updated. ${MESSAGE_UNAVAILABLE}`,
    ],
    [
      "a 403",
      () => errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION"),
      MESSAGE_FORBIDDEN,
    ],
  ])(
    "keeps the form with the user's choices and the last profile that arrived, without the failure, when a later read of the profile fails with %s, and Save still sends",
    async (_, failure, shownBehind) => {
      const { spy, stub } = stubPage();
      const { screen } = await renderPage();
      const dialog = await openEditRoles(screen);
      await toggle(dialog, "Admin");
      stub.profile = failure;

      await returnToForeground();

      // What Profile shows of the failure, behind the dialog.
      await expect
        .element(panelBehind(screen).getByText(shownBehind))
        .toBeInTheDocument();
      await nextFrames();
      expect(boxesOf(dialog)).toEqual([
        ["Admin", true],
        ["Restricted analyst", false],
        ["Vulnerability analyst", true],
      ]);
      expect(dialog.getByText(shownBehind).query()).toBeNull();
      expect(dialog.getByRole("progressbar").elements()).toHaveLength(0);
      await toggle(dialog, "Restricted analyst");
      await buttonOf(dialog, "Save").click();
      await expect.element(dialog).not.toBeInTheDocument();
      expect(changes(spy)).toEqual([
        { add: ["admin", "restricted_analyst"], remove: [] },
      ]);
    },
  );

  test("offers no checkbox for a role that the pinned contract does not list, which it never sends", async () => {
    const { spy, stub } = stubPage();
    stub.profile = () =>
      unlistedProfileResponse({
        ...ANA_PROFILE,
        roles: [
          {
            role: "fictional_role",
            group_name: MANUAL,
            assigned_by: null,
            created_at: ANA_PROFILE.created_at,
          },
          assignment("vulnerability_analyst", MANUAL, ALICE),
        ],
      });
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    expect(boxesOf(dialog)).toEqual([
      ["Admin", false],
      ["Restricted analyst", false],
      ["Vulnerability analyst", true],
    ]);

    await toggle(dialog, "Admin");
    await buttonOf(dialog, "Save").click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(changes(spy)).toEqual([{ add: ["admin"], remove: [] }]);
  });
});

describe("the submission", () => {
  test("adds roles without a confirmation, sending them as add, in the order of the pinned contract, with an empty remove, closes the dialog, returns the focus to Actions, and announces the outcome once the user is read again", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);

    await toggle(dialog, "Restricted analyst");
    await toggle(dialog, "Admin");
    await buttonOf(dialog, "Save").click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(changes(spy)).toEqual([
      { add: ["admin", "restricted_analyst"], remove: [] },
    ]);
    await expectFocusSettledOn(actionsButton(screen));
    await expect.poll(() => announcements()).toContain(ROLES_CHANGED);
    // The roles that the read after the change gives, in the heading row and
    // in Profile.
    await expect
      .element(
        screen
          .getByRole("region", { name: "Roles", exact: true })
          .getByRole("rowheader", { name: "Admin", exact: true }),
      )
      .toBeVisible();
  });

  test.each<[string, (dialog: Locator) => Promise<void>]>([
    ["as they opened", async () => undefined],
    [
      "once changed and then restored",
      async (dialog) => {
        await toggle(dialog, "Admin");
        await toggle(dialog, "Vulnerability analyst");
        await toggle(dialog, "Admin");
        await toggle(dialog, "Vulnerability analyst");
      },
    ],
  ])(
    "closes without a request when Save finds the checkboxes %s, and returns the focus to Actions",
    async (_, change) => {
      const { spy } = stubPage();
      const { screen } = await renderPage();
      const dialog = await openEditRoles(screen);
      await change(dialog);

      await buttonOf(dialog, "Save").click();

      await expect.element(dialog).not.toBeInTheDocument();
      expect(discardDialog(screen).query()).toBeNull();
      expect(changesOf(spy)).toEqual([]);
      await expectFocusSettledOn(actionsButton(screen));
    },
  );

  test("asks for confirmation before it removes a role, naming the role and the user, with the consequence, Cancel, which takes the focus, and Remove role, a danger button, without a request", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);

    await toggle(dialog, "Vulnerability analyst");
    await buttonOf(dialog, "Save").click();

    const confirmation = confirmationOf(
      screen,
      "Remove the role Vulnerability analyst from Ana Garcia?",
    );
    await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();
    await expect
      .element(confirmation.getByText(LOSES_ONE, { exact: true }))
      .toBeVisible();
    const action = buttonOf(confirmation, "Remove role");
    expect(getComputedStyle(action.element()).backgroundColor).toBe(DANGER);
    expect(confirmation.element().getBoundingClientRect().width).toBe(400);
    expect(changesOf(spy)).toEqual([]);
  });

  test.each<
    [string, (dialog: Locator) => Promise<void>, (dialog: Locator) => Locator]
  >([
    [
      "Save pressed with the pointer",
      async (dialog) => {
        await buttonOf(dialog, "Save").click();
      },
      (dialog) => buttonOf(dialog, "Save"),
    ],
    [
      "Save pressed from the keyboard",
      async (dialog) => {
        await press(buttonOf(dialog, "Save"));
      },
      (dialog) => buttonOf(dialog, "Save"),
    ],
    [
      "Enter on a checkbox, which submits the form",
      async (dialog) => {
        roleBox(dialog, "Vulnerability analyst").element().focus();
        await userEvent.keyboard("{Enter}");
      },
      (dialog) => roleBox(dialog, "Vulnerability analyst"),
    ],
  ])(
    "returns to the form on Cancel of the confirmation after %s, with the focus where it was and the checkboxes as they were, without a request",
    async (_, submit, focused) => {
      const { spy } = stubPage();
      const { screen } = await renderPage();
      const dialog = await openEditRoles(screen);
      await toggle(dialog, "Vulnerability analyst");
      await toggle(dialog, "Admin");

      await submit(dialog);
      const confirmation = confirmationOf(
        screen,
        "Remove the role Vulnerability analyst from Ana Garcia?",
      );
      await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();
      await buttonOf(confirmation, "Cancel").click();

      await expect.element(confirmation).not.toBeInTheDocument();
      await expectFocusSettledOn(focused(dialog));
      expect(boxesOf(dialog)).toEqual([
        ["Admin", true],
        ["Restricted analyst", false],
        ["Vulnerability analyst", false],
      ]);
      expect(changesOf(spy)).toEqual([]);
    },
  );

  test("sends the removal once Remove role confirms it, closing the confirmation, then closes the dialog once Sentinel confirms the change, returning the focus to Actions", async () => {
    const response = later();
    const { spy, stub } = stubPage();
    stub.setRoles = () => response.promise;
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    await toggle(dialog, "Vulnerability analyst");

    const confirmation = await saveAndConfirm(
      screen,
      dialog,
      "Remove the role Vulnerability analyst from Ana Garcia?",
    );

    await expect.element(confirmation).not.toBeInTheDocument();
    await expect.element(dialog).toBeVisible();
    expect(changes(spy)).toEqual([
      { add: [], remove: ["vulnerability_analyst"] },
    ]);

    const closing = answerClosing(dialog, actionsButton(screen), () => {
      response.resolve(profileResponse(profileOf(ANA, { roles: [] })));
    });

    await expect.element(dialog).not.toBeInTheDocument();
    expect(closing.couldTakeFocus()).toBe(true);
    await expectFocusSettledOn(actionsButton(screen));
    await expect.poll(() => announcements()).toContain(ROLES_CHANGED);
  });

  test("asks for the removal of several roles by their number, with Remove roles, and sends them all", async () => {
    const { spy } = showingRoles(ADMIN_AND_ANALYST);
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    await toggle(dialog, "Vulnerability analyst");
    await toggle(dialog, "Admin");

    await buttonOf(dialog, "Save").click();

    const confirmation = confirmationOf(
      screen,
      "Remove 2 roles from Ana Garcia?",
    );
    await expect
      .element(confirmation.getByText(LOSES_SEVERAL, { exact: true }))
      .toBeVisible();
    await buttonOf(confirmation, "Remove roles").click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(changes(spy)).toEqual([
      { add: [], remove: ["admin", "vulnerability_analyst"] },
    ]);
  });

  test("names in the confirmation the roles that the same Save adds, and sends both once confirmed", async () => {
    const { spy } = showingRoles([assignment("admin", MANUAL, ALICE)]);
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    await toggle(dialog, "Vulnerability analyst");
    await toggle(dialog, "Admin");
    await toggle(dialog, "Restricted analyst");

    await buttonOf(dialog, "Save").click();

    const confirmation = confirmationOf(
      screen,
      "Remove the role Admin from Ana Garcia?",
    );
    await expect
      .element(
        confirmation.getByText(
          `${LOSES_ONE} Ana Garcia gains Restricted analyst and Vulnerability analyst.`,
          { exact: true },
        ),
      )
      .toBeVisible();
    await buttonOf(confirmation, "Remove role").click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(changes(spy)).toEqual([
      {
        add: ["restricted_analyst", "vulnerability_analyst"],
        remove: ["admin"],
      },
    ]);
  });

  test("adds and removes roles in one request once the removal is confirmed", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    await toggle(dialog, "Admin");
    await toggle(dialog, "Vulnerability analyst");

    await saveAndConfirm(
      screen,
      dialog,
      "Remove the role Vulnerability analyst from Ana Garcia?",
    );

    await expect.element(dialog).not.toBeInTheDocument();
    expect(changes(spy)).toEqual([
      { add: ["admin"], remove: ["vulnerability_analyst"] },
    ]);
  });

  test.each<[string, UserRoleAssignmentData[], string[]]>([
    [
      "took the role that it removes away and gave another",
      [assignment("restricted_analyst", MANUAL, ALICE)],
      ["Restricted analyst"],
    ],
    [
      "gave the role that it adds",
      [
        assignment("admin", MANUAL, ALICE),
        assignment("vulnerability_analyst", MANUAL, ALICE),
      ],
      ["Admin", "Vulnerability analyst"],
    ],
  ])(
    "keeps the confirmation as Save found the change, and sends that change on Remove role, when a later read of the profile while it is open tells that another administrator %s",
    async (_, roles, shownBehind) => {
      const { spy, stub } = stubPage();
      const { screen } = await renderPage();
      const dialog = await openEditRoles(screen);
      await toggle(dialog, "Vulnerability analyst");
      await toggle(dialog, "Admin");
      await buttonOf(dialog, "Save").click();
      const confirmation = confirmationOf(
        screen,
        "Remove the role Vulnerability analyst from Ana Garcia?",
      );
      const consequence = confirmation.getByText(
        `${LOSES_ONE} Ana Garcia gains Admin.`,
        { exact: true },
      );
      await expect.element(consequence).toBeVisible();
      stub.profiles = [JOHN_PROFILE, profileOf(ANA, { roles })];

      await returnToForeground();

      // The roles that Profile shows behind the dialogs, as the read gives
      // them.
      await expect.poll(() => rolesBehind(screen)).toEqual(shownBehind);
      await nextFrames();
      await expect.element(consequence).toBeVisible();
      await buttonOf(confirmation, "Remove role").click();
      await expect.element(dialog).not.toBeInTheDocument();
      expect(changes(spy)).toEqual([
        { add: ["admin"], remove: ["vulnerability_analyst"] },
      ]);
    },
  );

  test("is busy while the change is in progress, its checkboxes read-only, sends one request, and cannot be closed", async () => {
    const response = later();
    const { spy, stub } = stubPage();
    stub.setRoles = () => response.promise;
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    await toggle(dialog, "Admin");

    await buttonOf(dialog, "Save").click();

    await expect
      .element(buttonOf(dialog, "Save"))
      .toHaveAttribute("aria-disabled", "true");
    await expect.element(buttonOf(dialog, "Cancel")).toBeDisabled();
    await expect
      .element(roleBox(dialog, "Restricted analyst"))
      .toHaveAttribute("aria-readonly", "true");
    await toggle(dialog, "Restricted analyst");
    await buttonOf(dialog, "Save").click({ force: true });
    await userEvent.keyboard("{Escape}");
    await nextFrames();
    await expect.element(dialog).toBeVisible();
    expect(discardDialog(screen).query()).toBeNull();
    await expect
      .element(roleBox(dialog, "Restricted analyst"))
      .not.toBeChecked();
    expect(changes(spy)).toHaveLength(1);

    response.resolve(errorResponse(503, "SERVICE_UNAVAILABLE"));

    await expect
      .element(roleBox(dialog, "Restricted analyst"))
      .not.toHaveAttribute("aria-readonly", "true");
  });
});

describe("the failures", () => {
  test("shows 409 USER_SELF_ROLE_REMOVAL of the signed-in administrator's own Admin role at the top of the form, as an error without a reference, announced, the focus returning from the confirmation to Save, and keeps the checkboxes", async () => {
    const { spy, stub } = stubPage();
    stub.setRoles = () => errorResponse(409, "USER_SELF_ROLE_REMOVAL");
    const { screen } = await renderPage(OWN_PROFILE, "John Doe");
    const dialog = await openEditRoles(screen, "John Doe");
    await toggle(dialog, "Admin");

    await saveAndConfirm(
      screen,
      dialog,
      "Remove the role Admin from John Doe?",
    );

    const error = dialog.getByText(MESSAGE_SELF_REMOVAL, { exact: true });
    await expect.element(error).toBeVisible();
    expect(backgroundBehind(error.element())).toBe(MESSAGE_TONES.danger);
    await expectAnnounced(MESSAGE_SELF_REMOVAL, buttonOf(dialog, "Save"));
    expect(dialog.getByText(/^Reference:/).query()).toBeNull();
    expect(error.element().getBoundingClientRect().bottom).toBeLessThan(
      roleBox(dialog, "Admin")
        .element()
        .closest("label")
        ?.getBoundingClientRect().top ?? 0,
    );
    await expect.element(roleBox(dialog, "Admin")).not.toBeChecked();
    expect(bodiesTo(spy, "POST", JOHN_ROLES)).toEqual([
      { add: [], remove: ["admin"] },
    ]);
  });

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
      "USER_SELF_ROLE_REMOVAL with another status, by its status, as an error",
      () => errorResponse(422, "USER_SELF_ROLE_REMOVAL"),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "404 USER_NOT_FOUND, which the dialog does not handle specifically, as an error",
      () => errorResponse(404, "USER_NOT_FOUND"),
      MESSAGE_GONE,
      "danger",
      false,
    ],
    [
      "403, as an error",
      () => errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION"),
      MESSAGE_FORBIDDEN,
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
      "a VALIDATION_ERROR, as an error",
      () => validationError([["body", "add", 0]]),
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
  ])(
    "shows %s at the top of the form, announced with its reference, while the focus stays on Save, and keeps the checkboxes, and reads the user again",
    async (_, failure, message, tone, referenced) => {
      const { spy, stub } = stubPage();
      stub.setRoles = failure;
      const { screen } = await renderPage();
      const dialog = await openEditRoles(screen);
      await toggle(dialog, "Admin");
      const reads = readsOf(spy, userPath(ANA.username));

      await buttonOf(dialog, "Save").click();

      const error = dialog.getByText(message, { exact: true });
      await expect.element(error).toBeVisible();
      expect(backgroundBehind(error.element())).toBe(MESSAGE_TONES[tone]);
      await expectAnnounced(
        referenced ? `${message} ${REFERENCE}` : message,
        buttonOf(dialog, "Save"),
      );
      expect(error.element().getBoundingClientRect().bottom).toBeLessThan(
        roleBox(dialog, "Admin")
          .element()
          .closest("label")
          ?.getBoundingClientRect().top ?? 0,
      );
      if (referenced) {
        await expect
          .element(dialog.getByText(REFERENCE, { exact: true }))
          .toBeVisible();
      } else {
        expect(dialog.getByText(/^Reference:/).query()).toBeNull();
      }
      await expect.element(roleBox(dialog, "Admin")).toBeChecked();
      await expect
        .poll(() => readsOf(spy, userPath(ANA.username)))
        .toBe(reads + 1);
    },
  );

  test("sends the change again after a failure, and closes once Sentinel confirms it", async () => {
    let failed = false;
    const { spy, stub } = stubPage();
    const { setRoles } = stub;
    stub.setRoles = (id, body) => {
      if (!failed) {
        failed = true;
        return errorResponse(503, "SERVICE_UNAVAILABLE");
      }
      return setRoles(id, body);
    };
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    await toggle(dialog, "Admin");
    await buttonOf(dialog, "Save").click();
    await expect
      .element(dialog.getByText(MESSAGE_UNCONFIRMED, { exact: true }))
      .toBeVisible();

    await buttonOf(dialog, "Save").click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(changes(spy)).toEqual([
      { add: ["admin"], remove: [] },
      { add: ["admin"], remove: [] },
    ]);
  });

  test.each<
    [string, string, string, () => Response, string, keyof typeof MESSAGE_TONES]
  >([
    [
      "the outcome of a change",
      OTHER_PROFILE,
      "Ana Garcia",
      () =>
        profileResponse(
          profileOf(ANA, {
            roles: [
              assignment("admin", MANUAL, ALICE),
              assignment("vulnerability_analyst", MANUAL, ALICE),
            ],
          }),
        ),
      ROLES_CHANGED,
      "success",
    ],
    [
      "409 USER_SELF_ROLE_REMOVAL",
      OWN_PROFILE,
      "John Doe",
      () => errorResponse(409, "USER_SELF_ROLE_REMOVAL"),
      MESSAGE_SELF_REMOVAL,
      "danger",
    ],
    [
      "a 503, as a warning",
      OTHER_PROFILE,
      "Ana Garcia",
      () => errorResponse(503, "SERVICE_UNAVAILABLE"),
      MESSAGE_UNCONFIRMED,
      "warning",
    ],
  ])(
    "shows %s that ends after the user left the page in the message area, naming the user, with a link to their Profile",
    async (_, path, name, answer, message, tone) => {
      const response = later();
      const { stub } = stubPage();
      stub.setRoles = () => response.promise;
      const { router, screen } = await renderPage(path, name);
      const dialog = await openEditRoles(screen, name);
      await toggle(
        dialog,
        name === "John Doe" ? "Restricted analyst" : "Admin",
      );
      await buttonOf(dialog, "Save").click();
      await expect
        .element(buttonOf(dialog, "Save"))
        .toHaveAttribute("aria-disabled", "true");

      await leavePage(router, screen);
      expect(discardDialog(screen).query()).toBeNull();
      response.resolve(answer());

      const shown = mainContent(screen).getByText(`${name}: ${message}`, {
        exact: true,
      });
      await expect.element(shown).toBeVisible();
      expect(backgroundBehind(shown.element())).toBe(MESSAGE_TONES[tone]);
      await expect
        .element(mainContent(screen).getByRole("link", { name, exact: true }))
        .toHaveAttribute("href", path);
    },
  );
});

describe("the question before discarding the input", () => {
  test.each(["Cancel", "Escape"])(
    "is not asked on %s without a change, which closes the dialog and returns the focus to Actions",
    async (way) => {
      stubPage();
      const { screen } = await renderPage();
      const dialog = await openEditRoles(screen);

      if (way === "Escape") {
        await userEvent.keyboard("{Escape}");
      } else {
        await buttonOf(dialog, "Cancel").click();
      }

      await expect.element(dialog).not.toBeInTheDocument();
      expect(discardDialog(screen).query()).toBeNull();
      await expectFocusSettledOn(actionsButton(screen));
    },
  );

  test("is not asked on Cancel while the profile loads", async () => {
    const profile = later();
    const { stub } = stubPage();
    stub.profile = () => profile.promise;
    const { screen } = await renderPage("/users/agarcia/api-keys");
    const dialog = await openWithoutForm(screen);

    await buttonOf(dialog, "Cancel").click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(discardDialog(screen).query()).toBeNull();
    profile.resolve(profileResponse(ANA_PROFILE));
  });

  test("is asked before Cancel or Escape discard changed checkboxes, saying that the roles aren't changed, which Keep editing keeps and Discard drops, closing the dialog", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    await toggle(dialog, "Admin");

    await buttonOf(dialog, "Cancel").click();

    const discard = discardDialog(screen);
    await expect
      .element(discard.getByRole("button", { name: "Keep editing" }))
      .toHaveFocus();
    await expect
      .element(
        discard.getByText("The roles of Ana Garcia aren't changed.", {
          exact: true,
        }),
      )
      .toBeVisible();
    await discard.getByRole("button", { name: "Keep editing" }).click();
    await expect.element(discard).not.toBeInTheDocument();
    await expect.element(roleBox(dialog, "Admin")).toBeChecked();

    roleBox(dialog, "Admin").element().focus();
    await userEvent.keyboard("{Escape}");
    await expect.element(discard).toBeVisible();
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
    expect(changesOf(spy)).toEqual([]);
  });

  test("is asked before a navigation discards changed checkboxes, which goes on with Discard", async () => {
    stubPage();
    const { router, screen } = await renderPage();
    const dialog = await openEditRoles(screen);
    await toggle(dialog, "Admin");

    router.history.push("/users/agarcia/identity-audit-log");

    const discard = discardDialog(screen);
    await expect.element(discard).toBeVisible();
    expect(router.state.location.pathname).toBe(OTHER_PROFILE);
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect
      .element(screen.getByRole("tabpanel", { name: "Identity audit log" }))
      .toBeVisible();
    await expect.element(dialog).not.toBeInTheDocument();
  });
});

describe("the reads after a change", () => {
  test.each<
    [
      string,
      string,
      string,
      UserData,
      string,
      (dialog: Locator) => Promise<void>,
    ]
  >([
    [
      "that adds a role of another user",
      OTHER_PROFILE,
      "Ana Garcia",
      ANA_PROFILE,
      "",
      async (dialog) => {
        await toggle(dialog, "Admin");
      },
    ],
    [
      "that removes a role of another user",
      OTHER_PROFILE,
      "Ana Garcia",
      ANA_PROFILE,
      "Remove the role Vulnerability analyst from Ana Garcia?",
      async (dialog) => {
        await toggle(dialog, "Vulnerability analyst");
      },
    ],
    [
      "of the signed-in user's own roles",
      OWN_PROFILE,
      "John Doe",
      JOHN_PROFILE,
      "",
      async (dialog) => {
        await toggle(dialog, "Restricted analyst");
      },
    ],
  ])(
    "%s reads again what the page shows: the signed-in user, the user, and their complete profile",
    async (_, path, name, profile, confirmation, change) => {
      const { spy } = stubPage();
      const { screen } = await renderPage(path, name);
      const dialog = await openEditRoles(screen, name);
      await readsEnded();
      const before = profileTabReads(spy, profile);

      await change(dialog);
      if (confirmation === "") {
        await buttonOf(dialog, "Save").click();
      } else {
        await saveAndConfirm(screen, dialog, confirmation);
      }

      await expect.element(dialog).not.toBeInTheDocument();
      const after = {
        me: before.me + 1,
        user: before.user + 1,
        profile: before.profile + 1,
      };
      await expect.poll(() => profileTabReads(spy, profile)).toEqual(after);
      await readsEnded();
      expect(profileTabReads(spy, profile)).toEqual(after);
      expect(bodiesTo(spy, "POST", rolesPath(profile.id))).toHaveLength(1);
    },
  );

  test("that Sentinel refuses reads again what the page shows too", async () => {
    const { spy, stub } = stubPage();
    stub.setRoles = () => errorResponse(409, "USER_SELF_ROLE_REMOVAL");
    const { screen } = await renderPage(OWN_PROFILE, "John Doe");
    const dialog = await openEditRoles(screen, "John Doe");
    await readsEnded();
    const before = profileTabReads(spy, JOHN_PROFILE);
    await toggle(dialog, "Admin");

    await saveAndConfirm(
      screen,
      dialog,
      "Remove the role Admin from John Doe?",
    );

    await expect
      .element(dialog.getByText(MESSAGE_SELF_REMOVAL, { exact: true }))
      .toBeVisible();
    await expect
      .poll(() => profileTabReads(spy, JOHN_PROFILE))
      .toEqual({
        me: before.me + 1,
        user: before.user + 1,
        profile: before.profile + 1,
      });
    await expect.element(heading(screen, "John Doe")).toBeInTheDocument();
  });
});

describe("removalConfirmation", () => {
  test("names the role, or the number of roles, the user, and the action, and says that the user loses what they give and that Sentinel unassigns them from the Tickets in New, Analysis, and Analyzed that they can no longer be the assignee of", () => {
    expect(
      removalConfirmation("Ana Garcia", {
        add: [],
        remove: ["restricted_analyst"],
      }),
    ).toEqual({
      title: "Remove the role Restricted analyst from Ana Garcia?",
      consequence:
        "Ana Garcia loses what the role gives at once, and Sentinel unassigns Ana Garcia from the Tickets in New, Analysis, and Analyzed that they can no longer be the assignee of.",
      action: "Remove role",
    });
    expect(
      removalConfirmation("Ana Garcia", {
        add: [],
        remove: ["admin", "restricted_analyst", "vulnerability_analyst"],
      }),
    ).toEqual({
      title: "Remove 3 roles from Ana Garcia?",
      consequence:
        "Ana Garcia loses what the roles give at once, and Sentinel unassigns Ana Garcia from the Tickets in New, Analysis, and Analyzed that they can no longer be the assignee of.",
      action: "Remove roles",
    });
  });

  test.each<[string, RoleValue[], string]>([
    ["one role", ["admin"], "Admin"],
    [
      "several roles",
      ["admin", "restricted_analyst"],
      "Admin and Restricted analyst",
    ],
  ])(
    "names %s that the same Save adds, after what the user loses, without changing the title or the action",
    (_, add, added) => {
      expect(
        removalConfirmation("Ana Garcia", {
          add,
          remove: ["vulnerability_analyst"],
        }),
      ).toEqual({
        title: "Remove the role Vulnerability analyst from Ana Garcia?",
        consequence: `Ana Garcia loses what the role gives at once, and Sentinel unassigns Ana Garcia from the Tickets in New, Analysis, and Analyzed that they can no longer be the assignee of. Ana Garcia gains ${added}.`,
        action: "Remove role",
      });
    },
  );

  test("offers the roles of the pinned contract in the order in which Sentinel returns them", () => {
    expect(ROLES).toEqual([
      "admin",
      "restricted_analyst",
      "vulnerability_analyst",
    ]);
  });
});

describe("manualRoles", () => {
  test("gives the roles that the user holds from an administrator, also those that an external group grants too, and none that only an external group grants", () => {
    expect(
      manualRoles(
        profileOf(ANA, {
          roles: [
            assignment("admin", "Admins"),
            assignment("admin", "SecurityTeam"),
            assignment("restricted_analyst", MANUAL, ALICE),
            assignment("restricted_analyst", "Auditors"),
            assignment("vulnerability_analyst"),
          ],
        }),
      ),
    ).toEqual(new Set(["restricted_analyst", "vulnerability_analyst"]));
  });
});

describe("isChecked", () => {
  test("follows the user's choice for a role whose checkbox they changed, and otherwise whether the user holds the role from an administrator", () => {
    const manual = new Set(["admin", "fictional_role"]);

    expect(ROLES.map((role) => isChecked(role, manual, new Map()))).toEqual([
      true,
      false,
      false,
    ]);
    expect(
      ROLES.map((role) =>
        isChecked(
          role,
          manual,
          new Map([
            ["admin", false],
            ["restricted_analyst", true],
          ]),
        ),
      ),
    ).toEqual([false, true, false]);
  });
});

describe("rolesBody", () => {
  test("adds the roles chosen checked that the user does not hold from an administrator, and removes those chosen unchecked that they do, in the order of the pinned contract", () => {
    expect(
      rolesBody(
        new Set(["vulnerability_analyst"]),
        new Map([
          ["vulnerability_analyst", false],
          ["restricted_analyst", true],
          ["admin", true],
        ]),
      ),
    ).toEqual({
      add: ["admin", "restricted_analyst"],
      remove: ["vulnerability_analyst"],
    });
  });

  test("sends nothing for a role that the user did not change, nor for a choice that the profile already shows", () => {
    expect(
      rolesBody(
        new Set(["admin", "fictional_role"]),
        new Map([
          ["admin", true],
          ["vulnerability_analyst", false],
        ]),
      ),
    ).toEqual({ add: [], remove: [] });
  });
});
