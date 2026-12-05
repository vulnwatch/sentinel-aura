import {
  createRoute,
  linkOptions,
  Outlet,
  useChildMatches,
  useLocation,
  useRouter,
} from "@tanstack/react-router";
import { createContext, use, useEffect, type ReactNode } from "react";
import type { UserDirectoryData } from "../api/generated/model";
import { useGetUser } from "../api/generated/users";
import { Avatar } from "../components/avatar";
import {
  DetailTabList,
  DetailTabPanel,
  DetailTabs,
  type DetailTab,
} from "../components/detail-tabs";
import { NotFound } from "../components/not-found";
import { PartRead, ScreenRead } from "../components/read-view";
import { ScreenHeading, useKeepScreen } from "../components/screen-heading";
import { displayName, Roles, UserLabels } from "../components/user";
import { useSignedInUser } from "../session-gate";
import { UserActions } from "./user/actions";
import { rootRoute } from "./root";

// The page of a user, User (docs/screens/user.md): one user, from Get User
// (Sentinel docs/features/identity/user-management.md, Get User), with its
// heading row, which ends with the actions of the administration of the user
// (src/routes/user/actions.tsx), and its tabs, each at a path under the path
// of the page: Activity (src/routes/user-activity.tsx), Profile
// (src/routes/user-profile.tsx), API keys (src/routes/user-api-keys.tsx), and
// Identity audit log (src/routes/user-identity-audit-log.tsx). The path of
// the page leads to the first tab that the signed-in user is shown, or shows
// the heading alone (src/routes/user-home.tsx).

// The address of the signed-in user's own page, which src/routes/own-page.tsx
// leads from, and which names no user: Sentinel never assigns the username me
// (Sentinel docs/conventions.md, Username Format).
const OWN_PAGE = "me";

// A username as Sentinel stores it: 1 to 64 characters, starting with a
// letter, of lower-case letters, digits, dots, hyphens, and underscores
// (Sentinel docs/conventions.md, Username Format).
const USERNAME = /^[a-z][a-z0-9._-]{0,63}$/;

// The id of a user, a UUID (Sentinel docs/api-spec.md, User Identifier
// Resolution), in lower case.
const USER_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// The identifier with which the page reads the user of the address: the
// address in lower case, since Sentinel stores a username in lower case and
// matches it exactly (docs/screen-map.md, Contract URLs), when it is a
// username or the id of a user; or undefined for any other address, which
// shows Not found without a request (docs/behaviors.md, Missing and
// Inaccessible Records). That includes me in any case, whose read would be
// that of the signed-in user, Get Current User, and which the router leads
// to the signed-in user's own page before this page shows.
export function userIdentifier(address: string): string | undefined {
  const identifier = address.toLowerCase();
  if (identifier === OWN_PAGE) {
    return undefined;
  }
  return USERNAME.test(identifier) || USER_ID.test(identifier)
    ? identifier
    : undefined;
}

// The identifier with which the page reads its user, for its tabs.
const UserScreenContext = createContext<string | null>(null);

// The user that the page shows, for a tab, which shows once the user has
// arrived: the read of the page, which this hook never sends itself, so that
// the data stays in the query cache (docs/conventions.md, Data Read from the
// API).
export function useShownUser(): UserDirectoryData {
  const identifier = use(UserScreenContext);
  const read = useGetUser(identifier ?? "", { query: { enabled: false } });
  if (identifier === null || read.data === undefined) {
    throw new Error("A tab of the page of a user shows outside its page");
  }
  return read.data.data;
}

// The tabs of the page, by their key, in their order.
const TAB_IDS = [
  "activity",
  "profile",
  "api-keys",
  "identity-audit-log",
] as const;
type TabId = (typeof TAB_IDS)[number];

const TAB_LABELS: Record<TabId, string> = {
  activity: "Activity",
  profile: "Profile",
  "api-keys": "API keys",
  "identity-audit-log": "Identity audit log",
};

// The tabs at a path below the path of the user, by the route of the path;
// at the path of the user itself, no tab is selected.
const TAB_ROUTES = new Map<string, TabId>([
  ["/users/$username/activity", "activity"],
  ["/users/$username/profile", "profile"],
  ["/users/$username/api-keys", "api-keys"],
  ["/users/$username/identity-audit-log", "identity-audit-log"],
]);

// The address of a tab of the page of the user with the username.
function tabHref(tab: TabId, username: string) {
  const params = { username };
  switch (tab) {
    case "activity":
      return linkOptions({ to: "/users/$username/activity", params });
    case "profile":
      return linkOptions({ to: "/users/$username/profile", params });
    case "api-keys":
      return linkOptions({ to: "/users/$username/api-keys", params });
    default:
      return linkOptions({
        to: "/users/$username/identity-audit-log",
        params,
      });
  }
}

// The tabs of the page that show, each at a path under the path of the user.
function tabsOf(username: string, shown: readonly TabId[]): DetailTab[] {
  return shown.map((id) => ({
    id,
    label: TAB_LABELS[id],
    href: tabHref(id, username),
  }));
}

// The tabs that the page shows to the signed-in user (docs/screens/user.md,
// Access), in their order, and whether the page is the signed-in user's own:
// which the identifier of the address tells until the user arrives, by the
// username or the id of the signed-in user, and then the user's id. Activity
// shows on the user's own page alone, since Sentinel lists only the caller's
// own events (Sentinel docs/features/tickets/ticket-audit-log.md, List My
// Ticket Events); Profile on every page to a user who holds manage_users,
// who reads the complete profile of any user (Sentinel
// docs/features/identity/user-management.md, Get User (Admin)); API keys and
// Identity audit log on the user's own page and on every page to a user who
// holds manage_users, who lists and revokes the keys of any user and lists
// the identity events of any user (Sentinel
// docs/features/identity/api-key-management.md, Lifecycle and Retention;
// Sentinel docs/features/identity/identity-audit-log.md, List Identity Audit
// Events); and each but Activity at its own path, whose panel then shows the
// API's refusal, so that the selected tab is among the tabs
// (docs/screen-map.md, Roles, Principles).
function useShownTabs(
  identifier: string,
  user: UserDirectoryData | undefined,
  selected: TabId | undefined,
): { own: boolean; tabs: TabId[] } | undefined {
  const me = useSignedInUser();
  // Only while the session ends, before the page leaves (src/session-gate.tsx).
  if (me === undefined) {
    return undefined;
  }
  const own =
    user === undefined
      ? identifier === me.username || identifier === me.id
      : user.id === me.id;
  const manages = me.capabilities.includes("manage_users");
  return {
    own,
    tabs: TAB_IDS.filter((id) => {
      if (id === "activity") {
        return own;
      }
      return (id !== "profile" && own) || manages || selected === id;
    }),
  };
}

// What the page leads from: its address, the username of the user once they
// have arrived, the tab of the address, if any, whether the page is the
// signed-in user's own, the first tab that shows, if any, and whether the
// address has search parameters.
interface Origin {
  address: string;
  username: string | undefined;
  selected: TabId | undefined;
  own: boolean;
  first: TabId | undefined;
  searched: boolean;
}

// Where the page leads from its address, in place of it in the browser
// history, or undefined where it stays (docs/screens/user.md, Navigation):
// from Activity of another user, to the path of the user, without the search
// parameters and the anchor of Activity; from the path of the user, to the
// first tab that shows, with the same search parameters and anchor, or,
// without a tab, to itself without its search parameters, keeping its anchor
// (docs/behaviors.md, Invalid Search Parameters); and from an address with
// another form than the username of the user who arrived, such as in upper
// case or with the user's id, to the address of the same tab with the
// username, with the same search parameters and anchor (docs/screen-map.md,
// Contract URLs; Browser History).
function destinationOf({
  address,
  username,
  selected,
  own,
  first,
  searched,
}: Origin) {
  const name = username ?? address;
  const page = linkOptions({
    to: "/users/$username",
    params: { username: name },
  });
  if (selected === "activity" && !own) {
    return { ...page, search: {} };
  }
  if (selected === undefined && first === undefined && searched) {
    return { ...page, search: {}, hash: true as const };
  }
  const tab = selected ?? first;
  if (tab !== selected || name !== address) {
    const destination = tab === undefined ? page : tabHref(tab, name);
    return { ...destination, search: true as const, hash: true as const };
  }
  return undefined;
}

interface UserHeadingProps {
  // The user once they have arrived.
  user: UserDirectoryData | undefined;
  // The actions of the screen, at the end of the row, once the user has
  // arrived (src/routes/user/actions.tsx).
  actions: ReactNode;
}

// The heading row of the page, at least as high as its three lines, 72 px,
// so that the tabs keep their place as the user arrives: the avatar at the
// large size, and 12 px after it, the display name, the level-one heading, in
// fg-muted for an inactive user, followed by the labels; below it @ and the
// username in text-14, fg-muted, followed 12 px later by the email in the
// same style, as text, since only a web address becomes a link
// (docs/behaviors.md, Links to Other Sites), which moves below the username
// where the line is too narrow; and 4 px below them the roles, a list named
// Roles. The name, the username, and the email wrap rather than end with an
// ellipsis, so that the page shows them whole (docs/behaviors.md,
// Representation of a User; docs/design-system.md, Representation of a
// User). Until the user arrives, the heading names the kind of screen, User,
// then the display name, without moving the focus (docs/behaviors.md,
// Accessibility, Focus after a navigation). The actions end the row, or go
// below it where the row is too narrow for both (docs/design-system.md,
// Detail Screens).
function UserHeading({ user, actions }: UserHeadingProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex min-h-18 min-w-0 grow basis-64 items-center gap-3">
        {user !== undefined && <Avatar user={user} size="large" />}
        <div className="flex min-w-0 flex-col wrap-anywhere">
          <div
            className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 ${user?.active === false ? "text-fg-muted" : ""}`}
          >
            <ScreenHeading>
              {user === undefined ? "User" : displayName(user)}
            </ScreenHeading>
            {user !== undefined && <UserLabels user={user} />}
          </div>
          {user !== undefined && (
            <>
              <p className="flex flex-wrap gap-x-3 text-14 text-fg-muted">
                <span>@{user.username}</span>
                <span>{user.email}</span>
              </p>
              <div className="mt-1 text-14">
                <Roles roles={user.roles} label="Roles" />
              </div>
            </>
          )}
        </div>
      </div>
      {actions !== null && (
        <div className="ms-auto flex items-center">{actions}</div>
      )}
    </div>
  );
}

interface UserFrameProps {
  // The username with which the tabs lead to their paths.
  username: string;
  user: UserDirectoryData | undefined;
  // The actions at the end of the heading row, or null.
  actions: ReactNode;
  // The tab that shows, if any, and the tabs that show.
  selected: TabId | undefined;
  tabs: readonly TabId[];
  // The place of the tab that shows.
  children: ReactNode;
}

// The heading row and, 12 px below it, the tabs, named User, which show at
// once, and the panel of the tab that shows (docs/design-system.md, Detail
// Screens; docs/behaviors.md, Loading); or, at the path of the user without
// a tab to show, the heading row alone, followed by what the path shows,
// such as the warning of a later read of the user. The page has no side
// column, so its heading row scrolls with the page.
function UserFrame({
  username,
  user,
  actions,
  selected,
  tabs,
  children,
}: UserFrameProps) {
  if (selected === undefined) {
    return (
      <>
        <UserHeading user={user} actions={actions} />
        <div className="mt-6">{children}</div>
      </>
    );
  }
  return (
    <DetailTabs selected={selected}>
      <UserHeading user={user} actions={actions} />
      <div className="mt-3">
        <DetailTabList
          label="User"
          tabs={tabsOf(username, tabs)}
          compact={false}
        />
      </div>
      <DetailTabPanel selected={selected}>{children}</DetailTabPanel>
    </DetailTabs>
  );
}

interface UserReadProps {
  // The username or id of the address, as the address gives it.
  address: string;
  // The identifier with which the page reads the user (userIdentifier).
  identifier: string;
}

// The read of the user, without which the page shows nothing: its failure
// replaces the page, its heading and tabs included, and a user who does not
// exist shows Not found (docs/behaviors.md, Where Errors Appear; Missing and
// Inaccessible Records). Where the page leads from its address
// (destinationOf), the destination takes its place in the browser history,
// and the page keeps the focus where it is, since the screen stays the same
// (docs/behaviors.md, Accessibility, Focus after a navigation;
// src/components/screen-heading.tsx).
function UserRead({ address, identifier }: UserReadProps) {
  const read = useGetUser(identifier);
  // The tab of the child that the outlet renders, rather than of the URL
  // that the router last resolved, which still names the tab of the page
  // before a navigation from it.
  const selected = useChildMatches({
    select: (matches): TabId | undefined =>
      matches
        .map((match) => TAB_ROUTES.get(match.routeId))
        .find((tab) => tab !== undefined),
  });
  const shown = useShownTabs(identifier, read.data?.data, selected);
  const tabs = shown?.tabs ?? [];
  const router = useRouter();
  const keepScreen = useKeepScreen();
  const username = read.data?.data.username;
  const first = tabs[0];
  const own = shown?.own;
  const searched = useLocation({
    select: (location) => location.searchStr !== "",
  });
  useEffect(() => {
    if (own === undefined) {
      return;
    }
    const destination = destinationOf({
      address,
      username,
      selected,
      own,
      first,
      searched,
    });
    if (destination !== undefined) {
      // Only once the router has shown the address: a navigation from another
      // screen that the page leads on from at once, before the router has
      // shown its address, changes the screen, and moves the focus to the
      // heading.
      const { location, resolvedLocation } = router.state;
      if (resolvedLocation?.href === location.href) {
        keepScreen(router.buildLocation(destination).pathname);
      }
      void router.navigate({ ...destination, replace: true });
    }
  }, [address, username, selected, own, first, searched, router, keepScreen]);
  return (
    <ScreenRead
      read={read}
      renderFrame={(place, data) => (
        <UserFrame
          username={username ?? address}
          user={data?.data}
          actions={
            data === undefined || own === undefined ? null : (
              <UserActions user={data.data} identifier={identifier} own={own} />
            )
          }
          selected={selected}
          tabs={tabs}
        >
          {place}
        </UserFrame>
      )}
      renderPlace={(user) => (
        <PartRead read={user}>
          {() => (
            <UserScreenContext value={identifier}>
              <Outlet />
            </UserScreenContext>
          )}
        </PartRead>
      )}
    />
  );
}

// The page of a user, at the path of the user and of each of their tabs.
function UserScreen() {
  const { username } = userRoute.useParams();
  const identifier = userIdentifier(username);
  return identifier === undefined ? (
    <NotFound />
  ) : (
    <UserRead address={username} identifier={identifier} />
  );
}

export const userRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/users/$username",
  component: UserScreen,
});
