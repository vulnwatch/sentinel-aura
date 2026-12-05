import { useQueryClient } from "@tanstack/react-query";
import { linkOptions } from "@tanstack/react-router";
import { useCallback } from "react";
import {
  getListAllApiKeysQueryKey,
  getListMyApiKeysQueryKey,
} from "../../api/generated/api-keys";
import {
  getListIdentityAuditEventsQueryKey,
  getListMyIdentityAuditEventsQueryKey,
} from "../../api/generated/identity-audit-log";
import type { ApiKeyStatus } from "../../api/generated/model";
import type { MessageRecord } from "../../components/message-area";
import { displayName, type UserFields } from "../../components/user";

// What the tab API keys of the page of a user
// (src/routes/user-api-keys.tsx) and its dialogs share: the names of the
// statuses and of Revoke, the record of the outcome of a change, and the
// reads after a change of the keys.

// The statuses of an API key that the pinned contract lists, in the order of
// their lifecycle, with their names (Sentinel
// docs/features/identity/api-key-management.md, Derived Status;
// docs/behaviors.md, Domain Terms). A map, so that a status that a later
// Sentinel release returns is looked up only among them
// (docs/conventions.md, Data Read from the API).
export const STATUSES = [
  "active",
  "expired",
  "revoked",
] as const satisfies readonly ApiKeyStatus[];

export type KnownStatus = (typeof STATUSES)[number];

const STATUS_NAMES = new Map<string, string>([
  ["active", "Active"],
  ["expired", "Expired"],
  ["revoked", "Revoked"],
]);

// The name of a status, or the status as received when the pinned contract
// does not list it (docs/behaviors.md, Unknown Values).
export function statusName(status: string): string {
  return STATUS_NAMES.get(status) ?? status;
}

// Whether Revoke applies to a key of the status: one that is not revoked,
// also one that has expired, which still holds its name (Sentinel
// docs/features/identity/api-key-management.md, API Key Name Rule). A status
// that the pinned contract does not list offers no action
// (docs/behaviors.md, Unknown Values).
export function isRevocable(status: string): boolean {
  return status === "active" || status === "expired";
}

// The name of Revoke, before the name of its key, by which the tab also
// finds it again in its row.
export const REVOKE = "Revoke API key";

// The record that the outcome of a change names when it ends after the user
// left the tab: the API keys of the user, with a link to them
// (docs/behaviors.md, Outcome of a Change).
export function apiKeysRecord(user: UserFields): MessageRecord {
  return {
    name: `API keys of ${displayName(user)}`,
    href: linkOptions({
      to: "/users/$username/api-keys",
      params: { username: user.username },
    }),
  };
}

// What a change of the API keys affects, which the tab reads again whatever
// its outcome (useChangeOutcome): every read of the signed-in user's own
// keys and of the keys of every user, and of the identity events of the
// signed-in user and of every user, where Sentinel records each creation and
// revocation of a key (docs/behaviors.md, Outcome of a Change; Sentinel
// docs/features/identity/identity-audit-log.md, Service Contract).
export function useReadAgain() {
  const client = useQueryClient();
  return useCallback(() => {
    for (const queryKey of [
      getListMyApiKeysQueryKey(),
      getListAllApiKeysQueryKey(),
      getListMyIdentityAuditEventsQueryKey(),
      getListIdentityAuditEventsQueryKey(),
    ]) {
      void client.invalidateQueries({ queryKey });
    }
  }, [client]);
}
