import {
  createRoute,
  linkOptions,
  Outlet,
  useChildMatches,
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
import { displayName, UserLabels } from "../components/user";
import { useSignedInUser } from "../session-gate";
import { rootRoute } from "./root";

// The page of a user, User (docs/screens/user.md): one user, from Get User
// (Sentinel docs/features/identity/user-management.md, Get User), with its
// heading row and its tabs, each at a path under the path of the page.
// Overview, at the path of the page, is its first tab
// (src/routes/user-overview.tsx), and API keys its second
// (src/routes/user-api-keys.tsx).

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

// The tabs of the page, by their key.
type TabId = "overview" | "api-keys";

// The tabs at a path below the path of the user, by the route of the path.
const TAB_ROUTES = new Map<string, TabId>([
  ["/users/$username/api-keys", "api-keys"],
]);

// The address of a tab of the page of the user with the username.
function tabHref(tab: TabId, username: string) {
  const params = { username };
  return tab === "api-keys"
    ? linkOptions({ to: "/users/$username/api-keys", params })
    : linkOptions({ to: "/users/$username", params });
}

// The tabs of the page, each at a path under the path of the user: Overview,
// and API keys where it shows (UserFrame).
function tabsOf(username: string, apiKeys: boolean): readonly DetailTab[] {
  return [
    { id: "overview", label: "Overview", href: tabHref("overview", username) },
    ...(apiKeys
      ? [
          {
            id: "api-keys",
            label: "API keys",
            href: tabHref("api-keys", username),
          },
        ]
      : []),
  ];
}

// Whether the page shows the tab API keys (docs/screens/user.md, Access): on
// the signed-in user's own page, which the identifier of the address names
// until the user arrives, and then the user's id; on every page to a user
// who holds manage_users, who lists and revokes the keys of any user
// (Sentinel docs/features/identity/api-key-management.md, Lifecycle and
// Retention); and at its own path, whose panel then shows the API's refusal,
// so that the selected tab is among the tabs (docs/screen-map.md, Roles,
// Principles).
function useApiKeysShown(
  identifier: string,
  user: UserDirectoryData | undefined,
  selected: TabId,
): boolean {
  const me = useSignedInUser();
  if (me === undefined) {
    return selected === "api-keys";
  }
  const own =
    user === undefined
      ? identifier === me.username || identifier === me.id
      : user.id === me.id;
  return (
    own || me.capabilities.includes("manage_users") || selected === "api-keys"
  );
}

interface UserHeadingProps {
  // The user once they have arrived.
  user: UserDirectoryData | undefined;
}

// The heading row of the page, at least as high as the avatar at the large
// size, 64 px, so that the tabs keep their place as the user arrives: the
// avatar, and 12 px after it, on two lines, the display name, the level-one
// heading, in fg-muted for an inactive user, followed by the labels, and
// below it @ and the username in text-14, fg-muted. The name and the username
// wrap rather than end with an ellipsis, so that the page shows them whole
// (docs/behaviors.md, Representation of a User; docs/design-system.md,
// Representation of a User). Until the user arrives, the heading names the
// kind of screen, User, then the display name, without moving the focus
// (docs/behaviors.md, Accessibility, Focus after a navigation).
function UserHeading({ user }: UserHeadingProps) {
  return (
    <div className="flex min-h-16 items-center gap-3">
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
          <p className="text-14 text-fg-muted">@{user.username}</p>
        )}
      </div>
    </div>
  );
}

interface UserFrameProps {
  // The username with which the tabs lead to their paths.
  username: string;
  user: UserDirectoryData | undefined;
  // The tab that shows, and whether the tab API keys shows.
  selected: TabId;
  apiKeys: boolean;
  // The place of the tab that shows.
  children: ReactNode;
}

// The heading row and, 12 px below it, the tabs, named User, which show at
// once, and the panel of the tab that shows (docs/design-system.md, Detail
// Screens; docs/behaviors.md, Loading). The page has no side column, so its
// heading row scrolls with the page.
function UserFrame({
  username,
  user,
  selected,
  apiKeys,
  children,
}: UserFrameProps) {
  return (
    <DetailTabs selected={selected}>
      <UserHeading user={user} />
      <div className="mt-3">
        <DetailTabList
          label="User"
          tabs={tabsOf(username, apiKeys)}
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
// Inaccessible Records). When the user read has another username than the
// address, such as for an address in upper case or with the user's id, the
// address of the same tab with the username, with the same search
// parameters and anchor, takes its place in the browser history
// (docs/screen-map.md, Contract URLs; Browser History), and the page keeps
// the focus where it is, since the screen stays the same (docs/behaviors.md,
// Accessibility, Focus after a navigation; src/components/screen-heading.tsx).
function UserRead({ address, identifier }: UserReadProps) {
  const read = useGetUser(identifier);
  // The tab of the child that the outlet renders, rather than of the URL
  // that the router last resolved, which still names the tab of the page
  // before a navigation from it.
  const selected = useChildMatches({
    select: (matches): TabId =>
      matches
        .map((match) => TAB_ROUTES.get(match.routeId))
        .find((tab) => tab !== undefined) ?? "overview",
  });
  const apiKeys = useApiKeysShown(identifier, read.data?.data, selected);
  const router = useRouter();
  const keepScreen = useKeepScreen();
  const username = read.data?.data.username;
  useEffect(() => {
    if (username !== undefined && username !== address) {
      const destination = tabHref(selected, username);
      keepScreen(router.buildLocation(destination).pathname);
      void router.navigate({
        ...destination,
        search: true,
        hash: true,
        replace: true,
      });
    }
  }, [username, address, selected, router, keepScreen]);
  return (
    <ScreenRead
      read={read}
      renderFrame={(place, data) => (
        <UserFrame
          username={username ?? address}
          user={data?.data}
          selected={selected}
          apiKeys={apiKeys}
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
