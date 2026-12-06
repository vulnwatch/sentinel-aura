import { createRoute, redirect } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { z } from "zod";
import type { UserData, UserRoleAssignmentData } from "../api/generated/model";
import { useGetUserAdmin } from "../api/generated/users";
import { AbsentValue } from "../components/absent-value";
import { FramedTable, type TableColumn } from "../components/data-table";
import { DateTime } from "../components/date-time";
import {
  DescriptionItem,
  DescriptionList,
} from "../components/description-list";
import { Part } from "../components/detail-screen";
import { PartRead } from "../components/read-view";
import { Actor, roleName } from "../components/user";
import { UserLink } from "../components/user-preview";
import { searchRedirect } from "../search-params";
import { useSignedInUser } from "../session-gate";
import { userRoute, useShownUser } from "./user";
import { eligibilityName, originName, typeName } from "./user/shared";

// The tab Profile of the page of a user (docs/screens/user.md, Profile): the
// complete profile of the user, from Get User (Admin), for a user who holds
// manage_users (Sentinel docs/features/identity/user-management.md, Get User
// (Admin)).

// The fields of the complete profile that the heading of the page does not
// show, in a description list (docs/design-system.md, Detail Screens): the
// type, by how the user signs in; the identifier of the external identity
// provider and the manager, which only an external user has (Sentinel
// docs/features/identity/user-service.md, External User Data Ownership);
// for which Tickets the user can be the assignee (Sentinel
// docs/features/identity/rbac.md, Assignment Eligibility Wire Format); the
// last sign-in, or Never; and when Sentinel created the user and last
// updated them. A field without a value shows an absent value
// (docs/behaviors.md, Absent Values).
function Details({ profile }: { profile: UserData }) {
  return (
    <DescriptionList>
      <DescriptionItem term="Type">{typeName(profile.source)}</DescriptionItem>
      <DescriptionItem term="External ID">
        {profile.external_id === null ? (
          <AbsentValue />
        ) : (
          <span className="font-mono wrap-anywhere">{profile.external_id}</span>
        )}
      </DescriptionItem>
      <DescriptionItem term="Manager">
        {profile.manager === null ? (
          <AbsentValue />
        ) : (
          <UserLink user={profile.manager} withUsername />
        )}
      </DescriptionItem>
      <DescriptionItem term="Assignee of">
        {eligibilityName(profile.assignment_eligibility)}
      </DescriptionItem>
      <DescriptionItem term="Last sign-in">
        {profile.last_login_at === null ? (
          <AbsentValue name="Never" />
        ) : (
          <DateTime value={profile.last_login_at} />
        )}
      </DescriptionItem>
      <DescriptionItem term="Created">
        <DateTime value={profile.created_at} />
      </DescriptionItem>
      <DescriptionItem term="Updated">
        <DateTime value={profile.updated_at} />
      </DescriptionItem>
    </DescriptionList>
  );
}

// The columns of the roles: the role, which names its row; its origin,
// Manual or the external group that grants it; who assigned it, in the full
// form at the small size with a link to their page, or System when Sentinel
// records no user, as for a role of the CLI or of an external group; and
// when (Sentinel docs/features/identity/user-management.md, Get User
// (Admin); docs/behaviors.md, Representation of a User).
const ROLE_COLUMNS: readonly TableColumn<UserRoleAssignmentData>[] = [
  {
    id: "role",
    name: "Role",
    isRowHeader: true,
    render: (assignment) => roleName(assignment.role),
  },
  {
    id: "origin",
    name: "Origin",
    grows: true,
    wraps: true,
    render: (assignment) => (
      <span className="wrap-anywhere">{originName(assignment.group_name)}</span>
    ),
  },
  {
    id: "assigned-by",
    name: "Assigned by",
    render: (assignment) =>
      assignment.assigned_by === null ? (
        <Actor actor={null} />
      ) : (
        <UserLink user={assignment.assigned_by} />
      ),
  },
  {
    id: "assigned",
    name: "Assigned",
    render: (assignment) => <DateTime value={assignment.created_at} />,
  },
];

// A role and its origin, which identify a row: a role held from several
// origins has a row for each (Sentinel docs/features/identity/rbac.md, Role
// Origins and Coexistence).
function assignmentId(assignment: UserRoleAssignmentData): string {
  return `${assignment.role} ${assignment.group_name}`;
}

// The roles of the user, each with its origin, in the order of Sentinel, by
// role and then by origin (Sentinel docs/features/identity/rbac.md, Role
// Wire Format), as a table (docs/design-system.md, Tables), or "No roles."
// without one (docs/behaviors.md, Empty States).
function RoleAssignments({ profile }: { profile: UserData }) {
  if (profile.roles.length === 0) {
    return <p className="text-15 text-fg-muted">No roles.</p>;
  }
  return (
    <FramedTable
      label="Roles"
      columns={ROLE_COLUMNS}
      rows={profile.roles}
      rowId={assignmentId}
    />
  );
}

// The complete profile in two parts: Details, then Roles.
function Profile({ profile }: { profile: UserData }) {
  return (
    <div className="*:not-first:mt-8 *:not-first:border-t *:not-first:border-border *:not-first:pt-6">
      <Part id="details" heading="Details">
        <div className="max-w-140">
          <Details profile={profile} />
        </div>
      </Part>
      <Part id="roles" heading="Roles">
        <RoleAssignments profile={profile} />
      </Part>
    </div>
  );
}

// The tab, with the complete profile of the user that the page shows, read
// by their id, which does not change as a username can. Its read needs
// manage_users, so the tab reads it again when a read of the signed-in user
// changes it, and the new read replaces the refusal of the earlier one
// (docs/behaviors.md, Loading); a user without it sees the refusal at the
// path of the tab, in place of the profile.
function UserProfile() {
  const user = useShownUser();
  const manages =
    useSignedInUser()?.capabilities.includes("manage_users") === true;
  const read = useGetUserAdmin(user.id);
  const managedBefore = useRef(manages);
  const { refetch } = read;
  useEffect(() => {
    if (managedBefore.current !== manages) {
      managedBefore.current = manages;
      void refetch();
    }
  }, [manages, refetch]);
  return (
    <PartRead read={read}>
      {(response) => <Profile profile={response.data} />}
    </PartRead>
  );
}

// The tab Profile, at its path under the path of the user. It accepts no
// search parameter, and removes every one from its URL, in place of the URL
// in the browser history (docs/behaviors.md, Invalid Search Parameters).
const profileSearch = z.object({});

export const userProfileRoute = createRoute({
  getParentRoute: () => userRoute,
  path: "profile",
  beforeLoad: ({ location, params }) => {
    const accepted = searchRedirect(profileSearch, location);
    if (accepted !== undefined) {
      throw redirect({ to: "/users/$username/profile", params, ...accepted });
    }
  },
  component: UserProfile,
});
