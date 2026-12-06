import { useQueryClient, type Query } from "@tanstack/react-query";
import { linkOptions } from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";
import type { MessageRecord } from "../../components/message-area";
import { useSignedInUser } from "../../session-gate";

// What the tab Profile of the page of a user (src/routes/user-profile.tsx)
// and the actions of the administration of a user (src/routes/user/actions.tsx)
// share: the names of the values of the complete profile, the record of the
// outcome of a change, and the reads after a change; and what the tabs of
// the page whose reads of another user need manage_users share
// (src/routes/user-profile.tsx; src/routes/user-api-keys.tsx;
// src/routes/user-identity-audit-log.tsx): the read again once a read of the
// signed-in user changes that capability.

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

// Whether a read is read again after a change: not one that its screen
// reads once, such as what a popover or the preview of a user reads as it
// opens, which is not read again while it stays open, and which its
// observers mark by not reading it again on the return of the tab; nor one
// whose result depends only on what it sends, such as the Base score of a
// CVSS vector, which never goes stale (docs/behaviors.md, Loading).
function readsAgain(query: Query): boolean {
  return query.observers.every(
    ({ options }) =>
      options.refetchOnWindowFocus !== false && options.staleTime !== Infinity,
  );
}

// What a change of a user affects, which the page reads again whatever its
// outcome (useChangeOutcome; docs/behaviors.md, Outcome of a Change): every
// read, since the user shows in most of them, as a user reference that
// carries their current name, bot marker, and picture, such as the assignee
// of a Ticket or the actor of an event (Sentinel docs/api-spec.md, User
// References in Responses); the signed-in user, whose roles give their
// capabilities when the change is theirs (docs/behaviors.md, The Signed-in
// User); and the Tickets, whose assignee marking a bot account, removing a
// role, or a deactivation can clear (Sentinel
// docs/features/identity/user-management.md, Bot Accounts; Set User Roles;
// Deactivate User). Only the reads that a screen shows are sent
// again; the others are read again when they show (readsAgain).
export function useReadAfterUserChange() {
  const client = useQueryClient();
  return useCallback(() => {
    void client.invalidateQueries({ predicate: readsAgain });
  }, [client]);
}

// Whether the signed-in user holds manage_users, which a read of another
// user's profile, API keys, or identity events needs (Sentinel
// docs/features/identity/rbac.md, Endpoint Permission Map). Once a
// read of the signed-in user changes it, the tab sends that read again, and
// the new read replaces the refusal or the data of the earlier one
// (docs/behaviors.md, Loading).
export function useManagesUsers(read: { refetch: () => Promise<unknown> }) {
  const manages =
    useSignedInUser()?.capabilities.includes("manage_users") === true;
  const managedBefore = useRef(manages);
  const { refetch } = read;
  useEffect(() => {
    if (managedBefore.current !== manages) {
      managedBefore.current = manages;
      void refetch();
    }
  }, [manages, refetch]);
  return manages;
}
