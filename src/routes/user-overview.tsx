import { createRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import type { RoleValue } from "../api/generated/model";
import {
  DescriptionItem,
  DescriptionList,
} from "../components/description-list";
import { searchRedirect } from "../search-params";
import { userRoute, useShownUser } from "./user";

// Overview, the first tab of the page of a user (docs/screens/user.md): the
// user's directory entry, the same for every user (Sentinel
// docs/features/identity/user-management.md, Get User).

// The names of the roles, as Sentinel's specifications name them, in
// sentence case (docs/behaviors.md, Domain Terms; Sentinel
// docs/features/identity/rbac.md, Predefined Roles). A map, so that a role
// that a later Sentinel release returns is looked up only among them
// (docs/conventions.md, Data Read from the API).
const ROLE_NAMES: ReadonlyMap<string, string> = new Map<RoleValue, string>([
  ["admin", "Admin"],
  ["vulnerability_analyst", "Vulnerability analyst"],
  ["restricted_analyst", "Restricted analyst"],
]);

// The name of a role, or the role as received when the pinned contract does
// not list it (docs/behaviors.md, Unknown Values).
export function roleName(role: string): string {
  return ROLE_NAMES.get(role) ?? role;
}

interface RolesProps {
  roles: readonly string[];
}

// The roles of a user, in the order of Sentinel (Sentinel
// docs/features/identity/rbac.md, Role Wire Format), separated by commas, or
// "No roles" in fg-muted, which names the absence precisely
// (docs/behaviors.md, Absent Values).
function Roles({ roles }: RolesProps) {
  if (roles.length === 0) {
    return <span className="text-fg-muted">No roles</span>;
  }
  return <>{roles.map(roleName).join(", ")}</>;
}

// The directory entry as a description list: the email, as text, since only
// a web address becomes a link (docs/behaviors.md, Links to Other Sites),
// breaking where it is longer than its place, and the roles.
function UserOverview() {
  const user = useShownUser();
  return (
    <DescriptionList>
      <DescriptionItem term="Email">
        <span className="wrap-anywhere">{user.email}</span>
      </DescriptionItem>
      <DescriptionItem term="Roles">
        <Roles roles={user.roles} />
      </DescriptionItem>
    </DescriptionList>
  );
}

// Overview accepts no search parameter (docs/behaviors.md, Invalid Search
// Parameters).
const userOverviewSearch = z.object({});

// Overview, at the path of the user. A URL with a search parameter leads to
// the URL without it, in place of the URL in the browser history, keeping
// its anchor (docs/screen-map.md, Browser History).
export const userOverviewRoute = createRoute({
  getParentRoute: () => userRoute,
  path: "/",
  beforeLoad: ({ location, params }) => {
    const accepted = searchRedirect(userOverviewSearch, location);
    if (accepted !== undefined) {
      throw redirect({ to: "/users/$username", params, ...accepted });
    }
  },
  component: UserOverview,
});
