import { useEffect, useState } from "react";
import {
  isRequestFailure,
  presentUserStatusFailure,
  userStatusRefusal,
} from "../../api/errors";
import type {
  DeactivationImpactData,
  UserDirectoryData,
} from "../../api/generated/model";
import {
  useDeactivateUserAdmin,
  useGetDeactivationImpactAdmin,
} from "../../api/generated/users";
import { Announcement } from "../../components/announcer";
import { useChangeOutcome, useMounted } from "../../components/change-outcome";
import { counted } from "../../components/count";
import { ErrorContent } from "../../components/error-in-place";
import type { MessageRecord } from "../../components/message-area";
import {
  ConfirmationDialog,
  type DialogError,
} from "../../components/modal-dialog";
import { PartRead } from "../../components/read-view";
import { displayName } from "../../components/user";
import { useReadAfterUserChange } from "./shared";

// The confirmation of Deactivate…, from Actions of the page of a user
// (src/routes/user/actions.tsx): its impact, Get Deactivation Impact, GET
// /api/v1/admin/users/{user}/deactivation-impact, then Deactivate User, POST
// /api/v1/admin/users/{user}/deactivate (Sentinel
// docs/features/identity/user-management.md, Get Deactivation Impact;
// Deactivate User).

// The text of the outcome of a deactivation.
export const DEACTIVATED = "Account deactivated.";

// What a deactivation ends, revokes, and unassigns at once, as the impact
// counts it: the sessions, the API keys that are not revoked, expired ones
// included, and the Tickets in New, Analysis, and Analyzed assigned to the
// user, as the other actions of the page name them (Sentinel
// docs/features/identity/user-management.md, Get Deactivation Impact;
// Sentinel docs/conventions.md, Ticket Status Category Terminology). Each
// count of zero is left out.
export function impactItems(
  name: string,
  impact: DeactivationImpactData,
): string[] {
  return [
    impact.sessions_count > 0
      ? `ends ${counted(impact.sessions_count, { one: "session", other: "sessions" })}`
      : undefined,
    impact.api_keys_count > 0
      ? `revokes ${counted(impact.api_keys_count, { one: "API key", other: "API keys" })}`
      : undefined,
    impact.tickets_count > 0
      ? `unassigns ${name} from ${counted(impact.tickets_count, { one: "Ticket", other: "Tickets" })} in New, Analysis, and Analyzed`
      : undefined,
  ].filter((item) => item !== undefined);
}

// The text that finds nothing to end, revoke, or unassign.
export const NOTHING_AFFECTED =
  "Sentinel finds no session to end, API key to revoke, or Ticket in New, Analysis, or Analyzed to unassign.";

// The consequence that the impact states, in its sentences: that the user can
// no longer sign in, and what Sentinel ends, revokes, and unassigns at once,
// which a reactivation does not restore (Sentinel
// docs/features/identity/user-service.md, reactivate_user()); or that the
// user is already inactive.
export function impactSentences(
  name: string,
  impact: DeactivationImpactData,
): { intro: string; items: string[]; closing: string | undefined } {
  if (impact.already_inactive) {
    return {
      intro: `${name} is already inactive.`,
      items: [],
      closing: undefined,
    };
  }
  const items = impactItems(name, impact);
  return items.length === 0
    ? {
        intro: `${name} can no longer sign in.`,
        items,
        closing: NOTHING_AFFECTED,
      }
    : {
        intro: `${name} can no longer sign in.`,
        items,
        closing: `Reactivating ${name} restores none of this.`,
      };
}

interface ImpactProps {
  name: string;
  impact: DeactivationImpactData;
}

// The consequence that the impact states (impactSentences), which the
// announcer of the page announces as it arrives, since the focus is on Cancel
// by then (docs/behaviors.md, Accessibility, Announcements; Dialogs).
// is_last_active_admin does not show: through the API it is always false,
// since the caller is an active administrator, whom Sentinel does not let
// deactivate themselves.
function Impact({ name, impact }: ImpactProps) {
  const { intro, items, closing } = impactSentences(name, impact);
  const spoken = [
    intro,
    items.length === 0 ? "" : `At once, Sentinel ${items.join(", ")}.`,
    closing ?? "",
  ]
    .filter((part) => part !== "")
    .join(" ");
  return (
    <div className="flex flex-col gap-3">
      <Announcement>{spoken}</Announcement>
      <p>{intro}</p>
      {items.length > 0 && (
        <div>
          <p>At once, Sentinel:</p>
          <ul className="list-disc ps-5">
            {items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {closing !== undefined && <p>{closing}</p>}
    </div>
  );
}

interface DeactivateDialogProps {
  // The user as the page shows them as the confirmation opens.
  user: UserDirectoryData;
  record: MessageRecord;
  onClose: () => void;
  // Tells that Sentinel confirmed the change, while the confirmation is on
  // the page, before the reads after it are sent (useChangeOutcome).
  onDone: (text: string) => void;
}

// The confirmation of Deactivate… (docs/behaviors.md, Confirmation):
// "Deactivate Alice Smith?", with the impact, which it reads as it opens and
// not again while it stays open, the loading indicator until it arrives, or
// its failure in its place, with the message of an external user or of the
// signed-in administrator's own account; then Cancel, which takes the focus,
// and Deactivate, a danger button, disabled until the impact arrives, and for
// a user whom the impact shows as already inactive, after which the page
// reads the user again. While the change is in progress, Deactivate is busy
// and the confirmation cannot be closed; once Sentinel confirms it, the
// confirmation closes. A failure shows at the top of the confirmation, which
// stays open, as a warning when Sentinel did not confirm the change
// (docs/behaviors.md, Where Errors Appear).
export function DeactivateDialog({
  user: shown,
  record,
  onClose,
  onDone,
}: DeactivateDialogProps) {
  const [user] = useState(() => shown);
  const name = displayName(user);
  const read = useGetDeactivationImpactAdmin(user.id, {
    query: { gcTime: 0, refetchOnWindowFocus: false },
  });
  const impact = read.data?.data;
  const readAfter = useReadAfterUserChange();
  const change = useDeactivateUserAdmin({
    mutation: useChangeOutcome(
      record,
      () => DEACTIVATED,
      readAfter,
      () => {
        onDone(DEACTIVATED);
      },
      presentUserStatusFailure,
    ),
  });
  const mounted = useMounted();
  const [error, setError] = useState<DialogError>();
  // A failure of the UI itself, which the router shows (src/router.ts).
  const [uiFailure, setUiFailure] = useState<{ error: unknown }>();
  // A user whom another administrator deactivated meanwhile: the page shows
  // them as they are.
  const alreadyInactive = impact?.already_inactive === true;
  useEffect(() => {
    if (alreadyInactive) {
      readAfter();
    }
  }, [alreadyInactive, readAfter]);
  if (uiFailure !== undefined) {
    throw uiFailure.error;
  }

  // Deactivate, which a busy button does not start
  // (src/components/button.tsx).
  const confirm = async () => {
    setError(undefined);
    try {
      await change.mutateAsync({ user: user.id });
    } catch (failure) {
      if (!mounted.current) {
        return;
      }
      if (!isRequestFailure(failure)) {
        setUiFailure({ error: failure });
        return;
      }
      const presentation = presentUserStatusFailure(failure);
      if (presentation !== undefined) {
        setError(presentation);
      }
    }
  };

  const refusal =
    impact === undefined && isRequestFailure(read.error)
      ? userStatusRefusal(read.error)
      : undefined;
  return (
    <ConfirmationDialog
      isOpen
      onCancel={onClose}
      title={`Deactivate ${name}?`}
      action="Deactivate"
      onConfirm={() => {
        void confirm();
      }}
      isBusy={change.isPending}
      actionDisabled={impact === undefined || impact.already_inactive}
      error={error}
    >
      {refusal === undefined ? (
        <PartRead read={read}>
          {({ data }) => <Impact name={name} impact={data} />}
        </PartRead>
      ) : (
        <>
          <Announcement>{refusal}</Announcement>
          <ErrorContent message={refusal} />
        </>
      )}
    </ConfirmationDialog>
  );
}
