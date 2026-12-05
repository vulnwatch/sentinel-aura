import { createRoute, linkOptions, Navigate } from "@tanstack/react-router";
import { useSignedInUser } from "../session-gate";
import { rootRoute } from "./root";

// /users/me, and each path of a tab under it, lead to the same path of the
// signed-in user's own page, with the same search parameters and anchor, in
// place of themselves in the browser history, so that a guide can lead a
// user to their own page without knowing the username (docs/screen-map.md,
// Contract URLs; Browser History). The router matches a path in any letter
// case, so /users/ME leads there too, and the page of a user never reads a
// user named me (src/routes/user.tsx). They show no screen of their own.

// The tabs of the page of a user, by the path under the path of the user.
type Tab = "page" | "activity" | "profile" | "api-keys" | "identity-audit-log";

// The address of a tab of the page of the user with the username.
function tabOf(tab: Tab, username: string) {
  const params = { username };
  switch (tab) {
    case "activity":
      return linkOptions({ to: "/users/$username/activity", params });
    case "profile":
      return linkOptions({ to: "/users/$username/profile", params });
    case "api-keys":
      return linkOptions({ to: "/users/$username/api-keys", params });
    case "identity-audit-log":
      return linkOptions({
        to: "/users/$username/identity-audit-log",
        params,
      });
    default:
      return linkOptions({ to: "/users/$username", params });
  }
}

interface OwnPageProps {
  tab: Tab;
}

function OwnPage({ tab }: OwnPageProps) {
  const user = useSignedInUser();
  if (user === undefined) {
    return null;
  }
  return <Navigate {...tabOf(tab, user.username)} search hash replace />;
}

function ownPageRoute<TPath extends string>(path: TPath, tab: Tab) {
  return createRoute({
    getParentRoute: () => rootRoute,
    path,
    component: () => <OwnPage tab={tab} />,
  });
}

export const ownPageRoutes = [
  ownPageRoute("/users/me", "page"),
  ownPageRoute("/users/me/activity", "activity"),
  ownPageRoute("/users/me/profile", "profile"),
  ownPageRoute("/users/me/api-keys", "api-keys"),
  ownPageRoute("/users/me/identity-audit-log", "identity-audit-log"),
] as const;
