import { createRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import {
  DescriptionItem,
  DescriptionList,
} from "../components/description-list";
import { Roles } from "../components/user";
import { searchRedirect } from "../search-params";
import { userRoute, useShownUser } from "./user";

// Overview, the first tab of the page of a user (docs/screens/user.md): the
// user's directory entry, the same for every user (Sentinel
// docs/features/identity/user-management.md, Get User).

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
