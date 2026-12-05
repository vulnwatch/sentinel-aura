import { createRoute } from "@tanstack/react-router";
import { userRoute } from "./user";

// The path of a user (docs/screens/user.md, Navigation): the page leads from
// it to the first tab that the signed-in user is shown, or, without one,
// shows its heading alone, and removes the search parameters of the path,
// none of which it accepts (src/routes/user.tsx). The path shows nothing of
// its own below the heading.
export const userHomeRoute = createRoute({
  getParentRoute: () => userRoute,
  path: "/",
  component: () => null,
});
