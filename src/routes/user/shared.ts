import { useQueryClient, type Query } from "@tanstack/react-query";
import { linkOptions } from "@tanstack/react-router";
import { useCallback } from "react";
import {
  getListIdentityAuditEventsQueryKey,
  getListMyIdentityAuditEventsQueryKey,
} from "../../api/generated/identity-audit-log";
import { getGetCurrentUserProfileQueryKey } from "../../api/generated/users";
import type { MessageRecord } from "../../components/message-area";

// What the tab Profile of the page of a user (src/routes/user-profile.tsx)
// and the actions of the administration of a user (src/routes/user/actions.tsx)
// share: the names of the values of the complete profile, the record of the
// outcome of a change, and the reads after a change.

// The origin of a role that an administrator assigned, through the API or the
// CLI, rather than an external group (Sentinel
// docs/features/identity/rbac.md, Role Origins and Coexistence).
export const MANUAL_ORIGIN = "_manual";

// The name of the origin of a role: Manual, or the external group that grants
// it, such as "External group SecurityTeam".
export function originName(groupName: string): string {
  return groupName === MANUAL_ORIGIN ? "Manual" : `External group ${groupName}`;
}

// The names of the types of a user, by how they sign in (Sentinel
// docs/features/identity/user-management.md, Get User (Admin);
// docs/behaviors.md, Domain Terms). A map, so that a value that a later
// Sentinel release returns is looked up only among them
// (docs/conventions.md, Data Read from the API).
const TYPE_NAMES = new Map<string, string>([
  ["local", "Local"],
  ["external", "External"],
]);

// The name of a type, or the type as received when the pinned contract does
// not list it (docs/behaviors.md, Unknown Values).
export function typeName(source: string): string {
  return TYPE_NAMES.get(source) ?? source;
}

// For which Tickets a user can be the assignee, by the value of their
// assignment eligibility (Sentinel docs/features/identity/rbac.md,
// Assignment Eligibility Wire Format).
const ELIGIBILITY_NAMES = new Map<string, string>([
  ["all", "Every Ticket"],
  ["non_confidential", "Tickets that aren't confidential"],
  ["none", "No Ticket"],
]);

// The words of an assignment eligibility, or the value as received when the
// pinned contract does not list it (docs/behaviors.md, Unknown Values).
export function eligibilityName(eligibility: string): string {
  return ELIGIBILITY_NAMES.get(eligibility) ?? eligibility;
}

// The record that the outcome of a change names when it ends after the user
// left the page: the profile of the user, with a link to it
// (docs/behaviors.md, Outcome of a Change).
// It names the user by their display name, and leads by their username.
export function profileRecord(name: string, username: string): MessageRecord {
  return {
    name,
    href: linkOptions({
      to: "/users/$username/profile",
      params: { username },
    }),
  };
}

// The first element of the key of a query, the path of its read.
function pathOf(query: Query): string {
  const [path] = query.queryKey;
  return typeof path === "string" ? path : "";
}

// The path of the reads of the signed-in user's own data, and the start of
// the paths under it, among the reads of users: the signed-in user, whose read the session keeps
// (src/session-gate.tsx), and their own records, such as their actions on
// Tickets, which a change of a user does not affect, but for their own
// identity events.
const OWN_PATH = getGetCurrentUserProfileQueryKey()[0];

// Whether a query reads a user, a list of users, or identity events: the
// directory entry and the complete profile of the user under each of their
// identifiers, the lists in which they show, such as those of the pickers of
// users, and the identity audit logs, where Sentinel records every change
// (Sentinel docs/features/identity/identity-audit-log.md, Service
// Contract).
function readsUsers(query: Query): boolean {
  const path = pathOf(query);
  if (path === OWN_PATH || path.startsWith(`${OWN_PATH}/`)) {
    return path === getListMyIdentityAuditEventsQueryKey()[0];
  }
  return (
    path.startsWith("/api/v1/users") ||
    path.startsWith("/api/v1/admin/users") ||
    path.startsWith(getListIdentityAuditEventsQueryKey()[0])
  );
}

// Whether a query reads Tickets, whose assignee a change of a user can clear.
function readsTickets(query: Query): boolean {
  return pathOf(query).startsWith("/api/v1/tickets");
}

// What a change of a user affects, which the page reads again whatever its
// outcome (useChangeOutcome; docs/behaviors.md, Outcome of a Change): every
// read of users and identity events (readsUsers); the signed-in user, when
// the change is theirs, whose roles give their capabilities
// (docs/behaviors.md, The Signed-in User); and the Tickets, when the change
// can unassign the user from some of them, as marking a bot account and
// removing a role can (Sentinel docs/features/identity/user-management.md,
// Bot Accounts; Set User Roles).
export function useReadAfterUserChange(own: boolean) {
  const client = useQueryClient();
  return useCallback(
    (unassigns: boolean) => {
      void client.invalidateQueries({ predicate: readsUsers });
      if (own) {
        void client.invalidateQueries({
          queryKey: getGetCurrentUserProfileQueryKey(),
        });
      }
      if (unassigns) {
        void client.invalidateQueries({ predicate: readsTickets });
      }
    },
    [client, own],
  );
}
