import { focusManager, type QueryClient } from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { page, type Locator } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { App } from "../../app";
import {
  RoleValue,
  type CurrentUserResponse,
  type DeactivationImpactData,
  type DeactivationImpactResponse,
  type UserActionDetailResponse,
  type UserData,
  type UserDirectoryData,
  type UserManagerData,
  type UserReference,
  type UserResponse,
  type UserRoleAssignmentData,
} from "../../api/generated/model";
import { getGetCurrentUserProfileQueryKey } from "../../api/generated/users";
import { createQueryClient } from "../../query-client";
import { createAppRouter } from "../../router";
import {
  errorResponse,
  jsonResponse,
  OTHER_USER,
  referenceOf,
  stubApi,
  urlOf,
} from "../../test-api";
import { ADMIN, ANA, JOHN } from "../user-api-keys/test-support";

// What the test files of the tab Profile of the page of a user
// (src/routes/user-profile.tsx) and of Actions in its heading row, with its
// dialogs (src/routes/user/), share: the paths of the API, the users and
// their complete profiles, the responses of the API to the page, which keep
// what its changes change, its rendering, the elements of Actions and of its
// dialogs, and the reads that a test counts or waits for.

export const ME = "/api/v1/users/me";
// The paths of Get User, below this one.
const USERS = "/api/v1/users/";
// The paths of Get User (Admin), Update User (Admin), Set User Roles, Reset
// User Password, Unlock User, Deactivate User, Reactivate User, and Get
// Deactivation Impact, below this one.
const ADMIN_USERS = "/api/v1/admin/users/";
// The reads of the other tabs of the page: List My Ticket Events, of
// Activity, whose path starts as those of Get User; List My API Keys and List
// All API Keys, of API keys; and List My Identity Audit Events, whose path
// starts as those of Get User, and List Identity Audit Events, of Identity
// audit log.
const MY_TICKET_EVENTS = "/api/v1/users/me/tickets/audit-log";
const MY_KEYS = "/api/v1/api-keys";
const ALL_KEYS = "/api/v1/admin/api-keys";
const MY_IDENTITY_EVENTS = "/api/v1/users/me/audit-log";
const ALL_IDENTITY_EVENTS = "/api/v1/admin/identity/audit-log";

// The path of Get User (Admin) and of Update User (Admin) of a user, and of
// Set User Roles, by the user's id.
export function profilePath(id: string): string {
  return `${ADMIN_USERS}${id}`;
}

export function rolesPath(id: string): string {
  return `${profilePath(id)}/roles`;
}

// The paths of Reset User Password, Unlock User, Deactivate User, Reactivate
// User, and Get Deactivation Impact of a user, by the user's id.
export function passwordPath(id: string): string {
  return `${profilePath(id)}/password`;
}

export function unlockPath(id: string): string {
  return `${profilePath(id)}/unlock`;
}

export function deactivatePath(id: string): string {
  return `${profilePath(id)}/deactivate`;
}

export function reactivatePath(id: string): string {
  return `${profilePath(id)}/reactivate`;
}

export function impactPath(id: string): string {
  return `${profilePath(id)}/deactivation-impact`;
}

// The path of Get User of a user, by the identifier of the address.
export function userPath(identifier: string): string {
  return `${USERS}${identifier}`;
}

// The tab Profile of the signed-in user's own page, John Doe's, and of the
// page of another user, Ana Garcia's.
export const OWN_PROFILE = "/users/jdoe/profile";
export const OTHER_PROFILE = "/users/agarcia/profile";

// The origin of a role that an administrator assigned (Sentinel
// docs/features/identity/rbac.md, Role Origins and Coexistence).
export const MANUAL = "_manual";

// John Doe, the signed-in user, as an administrator who holds manage_users,
// and Ana Garcia, another user (src/routes/user-api-keys/test-support.tsx).
export { ADMIN, ANA };

// Alice Smith, the administrator of OTHER_USER, as who assigned a role.
export const ALICE: UserReference = referenceOf(OTHER_USER);

// Bob Wilson, the manager of an external user, as Get User (Admin) returns
// a manager, with the email.
export const BOB: UserManagerData = {
  id: "00000000-0000-0000-0000-000000000009",
  username: "bwilson",
  full_name: "Bob Wilson",
  active: true,
  bot: false,
  avatar_url: null,
  email: "bob.wilson@example.com",
};

// When a role was assigned, the user was created, signed in last, and was
// last updated, and the instant of a change that the stub makes.
export const ASSIGNED_AT = "2099-10-02T09:15:00Z";
export const CREATED_AT = "2099-10-01T08:00:00Z";
export const SIGNED_IN_AT = "2099-10-12T07:45:00Z";
export const UPDATED_AT = "2099-10-05T16:20:00Z";
const CHANGED_AT = "2099-10-13T10:00:00Z";

// A role of a user, from its origin, with who assigned it, and when.
export function assignment(
  role: RoleValue,
  group: string = MANUAL,
  assignedBy: UserReference | null = null,
  createdAt: string = ASSIGNED_AT,
): UserRoleAssignmentData {
  return {
    role,
    group_name: group,
    assigned_by: assignedBy,
    created_at: createdAt,
  };
}

// The complete profile of a user, as Get User (Admin) returns it, from the
// directory entry: a local user, without a manager, who signed in, without
// roles, with the fields that a test sets.
export function profileOf(
  user: UserDirectoryData,
  fields: Partial<UserData> = {},
): UserData {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    full_name: user.full_name,
    active: user.active,
    bot: user.bot,
    avatar_url: user.avatar_url,
    source: "local",
    external_id: null,
    manager: null,
    roles: [],
    assignment_eligibility: user.assignment_eligibility,
    last_login_at: SIGNED_IN_AT,
    created_at: CREATED_AT,
    updated_at: UPDATED_AT,
    ...fields,
  };
}

// The complete profiles of the tests: Ana Garcia, a vulnerability analyst
// whom Alice Smith made one; and John Doe, the signed-in user, an
// administrator from the CLI, which records no user.
export const ANA_PROFILE = profileOf(ANA, {
  roles: [assignment("vulnerability_analyst", MANUAL, ALICE)],
});
export const JOHN_PROFILE = profileOf(JOHN, {
  roles: [assignment("admin")],
  assignment_eligibility: "none",
});

// Ana Garcia once deactivated.
export const INACTIVE_ANA_PROFILE: UserData = { ...ANA_PROFILE, active: false };

// The directory entry of a complete profile, as Get User returns it: each
// role once, in the order of the profile.
export function entryOf(profile: UserData): UserDirectoryData {
  return {
    id: profile.id,
    username: profile.username,
    email: profile.email,
    full_name: profile.full_name,
    active: profile.active,
    bot: profile.bot,
    avatar_url: profile.avatar_url,
    roles: [...new Set(profile.roles.map(({ role }) => role))],
    assignment_eligibility: profile.assignment_eligibility,
  };
}

// The response of Get User (Admin) and of its changes.
export function profileResponse(profile: UserData): Response {
  const body: UserResponse = { data: profile };
  return jsonResponse(200, body);
}

// The impact of a deactivation, as Get Deactivation Impact returns it: of an
// active user who is not the last active administrator, with 2 sessions, 3
// API keys, and 5 Tickets in New, Analysis, and Analyzed, with the fields
// that a test sets.
export function impactOf(
  fields: Partial<DeactivationImpactData> = {},
): DeactivationImpactData {
  return {
    already_inactive: false,
    is_last_active_admin: false,
    sessions_count: 2,
    api_keys_count: 3,
    tickets_count: 5,
    ...fields,
  };
}

// The response of Get Deactivation Impact.
export function impactResponse(impact: DeactivationImpactData): Response {
  const body: DeactivationImpactResponse = { data: impact };
  return jsonResponse(200, body);
}

// The response of Reset User Password and of Unlock User, whose detail the UI
// does not show.
export function actionDetailResponse(): Response {
  const body: UserActionDetailResponse = {
    data: { detail: "A fictional detail" },
  };
  return jsonResponse(200, body);
}

// The response of Get User (Admin) whose fields hold values that the pinned
// contract does not list, which a later Sentinel release can return.
export function unlistedProfileResponse(
  profile: Record<string, unknown>,
): Response {
  return jsonResponse(200, { data: profile });
}

interface Stub {
  // The signed-in user.
  user: CurrentUserResponse;
  // The complete profiles of the users that Sentinel knows, which its changes
  // replace.
  profiles: UserData[];
  // The response to Get User, given the identifier of the address.
  person: (identifier: string) => Response | Promise<Response>;
  // The response to Get User (Admin), given the id of the user.
  profile: (id: string) => Response | Promise<Response>;
  // The response to Update User (Admin), given the id and the body.
  update: (id: string, body: unknown) => Response | Promise<Response>;
  // The response to Set User Roles, given the id and the body.
  setRoles: (id: string, body: unknown) => Response | Promise<Response>;
  // The response to Reset User Password, given the id and the body.
  resetPassword: (id: string, body: unknown) => Response | Promise<Response>;
  // The response to Unlock User, given the id.
  unlock: (id: string) => Response | Promise<Response>;
  // The response to Deactivate User and to Reactivate User, given the id.
  deactivate: (id: string) => Response | Promise<Response>;
  reactivate: (id: string) => Response | Promise<Response>;
  // The response to Get Deactivation Impact, given the id.
  impact: (id: string) => Response | Promise<Response>;
}

// The profile that an update of Update User (Admin) gives a profile, as
// Sentinel gives it: the email trimmed and in lower case.
function updated(profile: UserData, body: unknown): UserData {
  if (typeof body !== "object" || body === null) {
    return { ...profile, updated_at: CHANGED_AT };
  }
  const email = "email" in body ? body.email : undefined;
  const fullName = "full_name" in body ? body.full_name : undefined;
  const bot = "bot" in body ? body.bot : undefined;
  return {
    ...profile,
    ...(typeof email === "string" ? { email: email.trim().toLowerCase() } : {}),
    ...(typeof fullName === "string" || fullName === null
      ? { full_name: fullName }
      : {}),
    ...(typeof bot === "boolean" ? { bot } : {}),
    updated_at: CHANGED_AT,
  };
}

// The roles of a list of the body of Set User Roles.
function rolesIn(body: unknown, key: "add" | "remove"): RoleValue[] {
  if (typeof body !== "object" || body === null) {
    return [];
  }
  let list: unknown;
  if (key === "add" && "add" in body) {
    list = body.add;
  } else if (key === "remove" && "remove" in body) {
    list = body.remove;
  }
  return Array.isArray(list)
    ? Object.values(RoleValue).filter((role) => list.includes(role))
    : [];
}

// The profile that Set User Roles gives a profile, as Sentinel gives it: the
// manual roles removed and added, by the signed-in user, every other origin
// unchanged, in the order of Sentinel, by role and then by origin (Sentinel
// docs/features/identity/rbac.md, Role Wire Format).
function withRoles(
  profile: UserData,
  body: unknown,
  by: UserReference,
): UserData {
  const remove = rolesIn(body, "remove");
  const roles = profile.roles.filter(
    ({ role, group_name: group }) => group !== MANUAL || !remove.includes(role),
  );
  for (const role of rolesIn(body, "add")) {
    if (
      !roles.some((each) => each.role === role && each.group_name === MANUAL)
    ) {
      roles.push(assignment(role, MANUAL, by, CHANGED_AT));
    }
  }
  return {
    ...profile,
    roles: roles.toSorted(
      (one, other) =>
        one.role.localeCompare(other.role) ||
        one.group_name.localeCompare(other.group_name),
    ),
    updated_at: CHANGED_AT,
  };
}

let client: QueryClient;

// Gives each test of the file that calls it at its top level a query client of
// its own and the viewport of the tests, and restores after it what else the
// test changed. The viewport stays as a test leaves it: the next test sets it
// again, and Vitest gives the next test file its default viewport as that
// file starts. Every change of the viewport is a chance for Chromium's
// compositor to deadlock, which stops the page of the test file for good
// (#501), so the tests change it no more often than they need.
export function prepareEachTest() {
  beforeEach(async () => {
    client = createQueryClient();
    // The delay between attempts is TanStack Query's; the tests remove it.
    client.setDefaultOptions({
      queries: { ...client.getDefaultOptions().queries, retryDelay: 0 },
    });
    await page.viewport(1280, 800);
  });

  afterEach(async () => {
    // Before the responses go, so that the screen of the test reads nothing
    // more.
    await cleanup();
    client.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
    focusManager.setFocused(undefined);
    document.title = "Sentinel";
    window.scrollTo(0, 0);
  });
}

// Answers the read of the signed-in user, by default John Doe as an
// administrator; Get User and Get User (Admin), from the complete profiles,
// by default those of John Doe and Ana Garcia, Get User (Admin) with 403 to a
// user without manage_users, as Sentinel answers it as the request arrives,
// and both with 404 USER_NOT_FOUND for every other user; Update User (Admin),
// Set User Roles, Deactivate User, and Reactivate User, which change the
// profile as Sentinel does; Reset User Password and Unlock User, which change
// nothing that a read returns; Get Deactivation Impact, with the impact of
// impactOf, already inactive for an inactive user; and the reads of the other
// tabs without events or keys; as the test sets them; and returns the stub,
// which a test can change, and the spy, whose calls name the requests.
export function stubPage(fields: Partial<Stub> = {}) {
  const stub: Stub = {
    user: ADMIN,
    profiles: [JOHN_PROFILE, ANA_PROFILE],
    person: (identifier) => {
      const profile = stub.profiles.find(
        (each) => each.username === identifier || each.id === identifier,
      );
      return profile === undefined
        ? errorResponse(404, "USER_NOT_FOUND")
        : jsonResponse(200, { data: entryOf(profile) });
    },
    profile: (id) => {
      if (!stub.user.data.capabilities.includes("manage_users")) {
        return errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION");
      }
      const profile = stub.profiles.find((each) => each.id === id);
      return profile === undefined
        ? errorResponse(404, "USER_NOT_FOUND")
        : profileResponse(profile);
    },
    update: (id, body) => change(id, (profile) => updated(profile, body)),
    setRoles: (id, body) =>
      change(id, (profile) => withRoles(profile, body, referenceOf(stub.user))),
    resetPassword: (id) => detail(id),
    unlock: (id) => detail(id),
    deactivate: (id) =>
      change(id, (profile) => ({
        ...profile,
        active: false,
        updated_at: CHANGED_AT,
      })),
    reactivate: (id) =>
      change(id, (profile) => ({
        ...profile,
        active: true,
        updated_at: CHANGED_AT,
      })),
    impact: (id) => {
      const profile = stub.profiles.find((each) => each.id === id);
      return profile === undefined
        ? errorResponse(404, "USER_NOT_FOUND")
        : impactResponse(impactOf({ already_inactive: !profile.active }));
    },
    ...fields,
  };
  const change = (id: string, next: (profile: UserData) => UserData) => {
    const profile = stub.profiles.find((each) => each.id === id);
    if (profile === undefined) {
      return errorResponse(404, "USER_NOT_FOUND");
    }
    const changed = next(profile);
    stub.profiles = stub.profiles.map((each) =>
      each.id === id ? changed : each,
    );
    return profileResponse(changed);
  };
  const detail = (id: string) =>
    stub.profiles.some((each) => each.id === id)
      ? actionDetailResponse()
      : errorResponse(404, "USER_NOT_FOUND");
  const noEvents = { data: [], meta: { total: 0, page: 1, per_page: 50 } };
  const noKeys = { data: [], meta: { total: 0, page: 1, per_page: 20 } };
  const spy = stubApi((request) => {
    if (request.path === ME) {
      return jsonResponse(200, stub.user);
    }
    // Before Get User, whose paths they share the start of.
    if (
      request.path === MY_TICKET_EVENTS ||
      request.path === MY_IDENTITY_EVENTS ||
      request.path === ALL_IDENTITY_EVENTS
    ) {
      return jsonResponse(200, noEvents);
    }
    if (request.path === MY_KEYS || request.path === ALL_KEYS) {
      return jsonResponse(200, noKeys);
    }
    if (request.path.startsWith(USERS)) {
      return stub.person(decodeURIComponent(request.path.slice(USERS.length)));
    }
    if (request.path.startsWith(ADMIN_USERS)) {
      const [id = "", action] = request.path
        .slice(ADMIN_USERS.length)
        .split("/");
      const post = request.method === "POST";
      if (action === "roles" && post) {
        return stub.setRoles(id, request.body);
      }
      if (action === "password" && post) {
        return stub.resetPassword(id, request.body);
      }
      if (action === "unlock" && post) {
        return stub.unlock(id);
      }
      if (action === "deactivate" && post) {
        return stub.deactivate(id);
      }
      if (action === "reactivate" && post) {
        return stub.reactivate(id);
      }
      if (action === "deactivation-impact" && request.method === "GET") {
        return stub.impact(id);
      }
      if (action === undefined && request.method === "PATCH") {
        return stub.update(id, request.body);
      }
      if (action === undefined) {
        return stub.profile(id);
      }
    }
    return errorResponse(404, "RESOURCE_NOT_FOUND");
  });
  return { stub, spy };
}

export async function renderApp(path: string) {
  const router = createAppRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const screen = await render(<App router={router} queryClient={client} />);
  return { router, screen };
}

export type Screen = Awaited<ReturnType<typeof renderApp>>["screen"];
type Router = Awaited<ReturnType<typeof renderApp>>["router"];

export function heading(screen: Screen, name: string) {
  return screen.getByRole("heading", { level: 1, name, exact: true });
}

// Renders the page at the path and waits until it shows the user.
export async function renderPage(path = OTHER_PROFILE, name = "Ana Garcia") {
  const rendered = await renderApp(path);
  await expect.element(heading(rendered.screen, name)).toBeVisible();
  return rendered;
}

// The panel of Profile.
export function profilePanel(screen: Screen) {
  return screen.getByRole("tabpanel", { name: "Profile", exact: true });
}

// Actions, named by the user, and its menu, which takes the same name.
export function actionsButton(screen: Screen, name = "Ana Garcia") {
  return screen.getByRole("button", {
    name: `Actions of ${name}`,
    exact: true,
  });
}

export function actionsMenu(screen: Screen, name = "Ana Garcia") {
  return screen.getByRole("menu", { name: `Actions of ${name}`, exact: true });
}

export function itemOf(menu: Locator, name: string) {
  return menu.getByRole("menuitem", { name, exact: true });
}

// Opens Actions and waits until its menu shows.
export async function openActions(screen: Screen, name = "Ana Garcia") {
  await actionsButton(screen, name).click();
  const menu = actionsMenu(screen, name);
  await expect.element(menu).toBeVisible();
  return menu;
}

export function editProfileDialog(screen: Screen, name = "Ana Garcia") {
  return screen.getByRole("dialog", {
    name: `Edit the profile of ${name}`,
    exact: true,
  });
}

export function editRolesDialog(screen: Screen, name = "Ana Garcia") {
  return screen.getByRole("dialog", {
    name: `Edit the roles of ${name}`,
    exact: true,
  });
}

// Reset password…, titled by the user, or "Reset your password" on the
// signed-in user's own page.
export function resetPasswordDialog(screen: Screen, name = "Ana Garcia") {
  return screen.getByRole("dialog", {
    name:
      name === "your password"
        ? "Reset your password"
        : `Reset the password of ${name}`,
    exact: true,
  });
}

// The confirmations of Unlock… and of Deactivate…, named by the user.
export function unlockConfirmation(screen: Screen, name = "Ana Garcia") {
  return screen.getByRole("dialog", {
    name: `Unlock ${name}?`,
    exact: true,
  });
}

export function deactivateConfirmation(screen: Screen, name = "Ana Garcia") {
  return screen.getByRole("dialog", {
    name: `Deactivate ${name}?`,
    exact: true,
  });
}

export function discardDialog(screen: Screen) {
  return screen.getByRole("dialog", { name: "Discard changes?", exact: true });
}

export function emailField(dialog: Locator) {
  return dialog.getByRole("textbox", { name: "Email", exact: true });
}

export function fullNameField(dialog: Locator) {
  return dialog.getByRole("textbox", {
    name: "Full name (optional)",
    exact: true,
  });
}

export function botBox(dialog: Locator) {
  return dialog.getByRole("checkbox", { name: "Bot account", exact: true });
}

// The fields of a new password of Reset password…, by their labels, whatever
// their characters show.
export function newPasswordField(dialog: Locator) {
  return dialog.getByLabelText("New password", { exact: true });
}

export function confirmedPasswordField(dialog: Locator) {
  return dialog.getByLabelText("Confirm new password", { exact: true });
}

// The checkbox of a role, by its name, such as Admin.
export function roleBox(dialog: Locator, name: string) {
  return dialog.getByRole("checkbox", { name, exact: true });
}

export function buttonOf(dialog: Locator, name: string) {
  return dialog.getByRole("button", { name, exact: true });
}

// Opens Edit profile… from Actions and waits until Email has the focus.
export async function openEditProfile(screen: Screen, name = "Ana Garcia") {
  const menu = await openActions(screen, name);
  await itemOf(menu, "Edit profile…").click();
  const dialog = editProfileDialog(screen, name);
  await expect.element(emailField(dialog)).toHaveFocus();
  return dialog;
}

// Opens Edit roles… from Actions and waits until the first checkbox, Admin,
// has the focus.
export async function openEditRoles(screen: Screen, name = "Ana Garcia") {
  const menu = await openActions(screen, name);
  await itemOf(menu, "Edit roles…").click();
  const dialog = editRolesDialog(screen, name);
  await expect.element(roleBox(dialog, "Admin")).toHaveFocus();
  return dialog;
}

// Opens Reset password… from Actions, named by the user, and waits until New
// password has the focus; the dialog is titled as resetPasswordDialog names
// it, by the user or, on the signed-in user's own page, by "your password".
export async function openResetPassword(
  screen: Screen,
  name = "Ana Garcia",
  titled = name,
) {
  const menu = await openActions(screen, name);
  await itemOf(menu, "Reset password…").click();
  const dialog = resetPasswordDialog(screen, titled);
  await expect.element(newPasswordField(dialog)).toHaveFocus();
  return dialog;
}

// Opens Unlock… from Actions and waits until Cancel of its confirmation has
// the focus.
export async function openUnlock(screen: Screen, name = "Ana Garcia") {
  const menu = await openActions(screen, name);
  await itemOf(menu, "Unlock…").click();
  const confirmation = unlockConfirmation(screen, name);
  await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();
  return confirmation;
}

// Opens Deactivate… from Actions and waits until its confirmation shows.
export async function openDeactivate(screen: Screen, name = "Ana Garcia") {
  const menu = await openActions(screen, name);
  await itemOf(menu, "Deactivate…").click();
  const confirmation = deactivateConfirmation(screen, name);
  await expect.element(confirmation).toBeVisible();
  return confirmation;
}

// Checks or unchecks a checkbox with a press of its label, as the user does.
export async function toggle(dialog: Locator, label: string) {
  await dialog.getByText(label, { exact: true }).click();
}

// How many reads of the path the spy received, without the changes sent to
// the same path.
export function readsOf(spy: ReturnType<typeof stubApi>, path: string): number {
  return spy.mock.calls.filter(
    ([input, init]) =>
      urlOf(input).pathname === path && (init?.method ?? "GET") === "GET",
  ).length;
}

// How many reads the spy received, of every path.
export function everyRead(spy: ReturnType<typeof stubApi>): number {
  return spy.mock.calls.filter(([, init]) => (init?.method ?? "GET") === "GET")
    .length;
}

// How many reads the spy received of what the tab Profile of the page of a
// user shows: the signed-in user, the user, by their username, and their
// complete profile, by their id.
export function profileTabReads(
  spy: ReturnType<typeof stubApi>,
  user: UserData,
): { me: number; user: number; profile: number } {
  return {
    me: readsOf(spy, ME),
    user: readsOf(spy, userPath(user.username)),
    profile: readsOf(spy, profilePath(user.id)),
  };
}

// The bodies of the requests of the spy with the method to the path.
export function bodiesTo(
  spy: ReturnType<typeof stubApi>,
  method: string,
  path: string,
): unknown[] {
  return spy.mock.calls
    .filter(
      ([input, init]) =>
        init?.method === method && urlOf(input).pathname === path,
    )
    .map(([, init]) =>
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    );
}

// The paths of the changes that the spy received.
export function changesOf(spy: ReturnType<typeof stubApi>): string[] {
  return spy.mock.calls
    .filter(([, init]) => (init?.method ?? "GET") !== "GET")
    .map(([input, init]) => `${init?.method} ${urlOf(input).pathname}`);
}

// Waits until no read of the path is in progress and the screen shows its
// outcome: TanStack Query tells the screen of the end of a read in a later
// task, which runs before this one ends.
export async function readEnded(path: string) {
  await expect
    .poll(() => client.isFetching({ queryKey: [path] }), { interval: 0 })
    .toBe(0);
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

// Waits until no read is in progress.
export async function readsEnded() {
  await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
}

// The tab returns to the foreground after being hidden, once no read is in
// progress: a return during a read joins it rather than reading again
// (TanStack Query's Query.onFocus).
export async function returnToForeground() {
  await readsEnded();
  focusManager.setFocused(false);
  focusManager.setFocused(true);
}

// Reads the signed-in user again, and nothing else, as the session gate does
// after a 403 of another read (src/session-gate.tsx), once no read is in
// progress, and waits until that read has ended.
export async function readSignedInUserAgain() {
  await readsEnded();
  await client.invalidateQueries({
    queryKey: getGetCurrentUserProfileQueryKey(),
    exact: true,
  });
}

// Leaves the page for a screen that is not built yet, which shows Not found,
// while a change is in progress.
export async function leavePage(router: Router, screen: Screen) {
  await router.navigate({ to: "/my-packages" });
  await expect.element(heading(screen, "Not found")).toBeVisible();
}
