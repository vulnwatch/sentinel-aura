import { useState } from "react";
import { isRequestFailure, presentChangeFailure } from "../../api/errors";
import type { UserDirectoryData } from "../../api/generated/model";
import { useUnlockUserAdmin } from "../../api/generated/users";
import { useChangeOutcome, useMounted } from "../../components/change-outcome";
import type { MessageRecord } from "../../components/message-area";
import {
  ConfirmationDialog,
  type DialogError,
} from "../../components/modal-dialog";
import { displayName } from "../../components/user";

// The confirmation of Unlock…, from Actions of the page of a user
// (src/routes/user/actions.tsx): Unlock User, POST
// /api/v1/admin/users/{user}/unlock (Sentinel
// docs/features/identity/user-management.md, Unlock User).

// The text of the outcome of Unlock, which does not say that the account was
// locked: Sentinel does not tell, and clears the count of failed sign-ins
// whether or not it locks the account (Sentinel
// docs/features/identity/user-service.md, unlock_user()).
export const UNLOCKED =
  "Account unlocked. If failed sign-ins had locked it, it can sign in again now.";

// The consequence that the confirmation states: Sentinel clears the failed
// sign-ins that lock an account, whether or not they have locked it, and no
// action of the UI counts them again (Sentinel
// docs/features/identity/local-authentication.md, Account lockout).
export function unlockConsequence(name: string): string {
  return `Sentinel clears the failed sign-ins of ${name}, so that they can sign in again at once if those had locked the account. Sentinel doesn't tell whether it's locked. This can't be undone.`;
}

interface UnlockDialogProps {
  // The user as the page shows them as the confirmation opens.
  user: UserDirectoryData;
  record: MessageRecord;
  onClose: () => void;
  // Tells that Sentinel confirmed the change, while the confirmation is on
  // the page (useChangeOutcome).
  onDone: (text: string) => void;
}

// The confirmation of Unlock… (docs/behaviors.md, Confirmation), since no
// action of the UI undoes it: "Unlock Alice Smith?", with its consequence,
// then Cancel, which takes the focus, and Unlock, a danger button. While the
// change is in progress, Unlock is busy and the confirmation cannot be
// closed; once Sentinel confirms it, the confirmation closes. Unlock changes
// nothing that a read returns, so nothing is read again after it (Sentinel
// docs/features/identity/user-service.md, unlock_user()). A failure shows at
// the top of the confirmation, which stays open, as a warning when Sentinel
// did not confirm the change (docs/behaviors.md, Where Errors Appear); the
// screen handles no code of Unlock User specifically.
export function UnlockDialog({
  user: shown,
  record,
  onClose,
  onDone,
}: UnlockDialogProps) {
  const [user] = useState(() => shown);
  const name = displayName(user);
  const change = useUnlockUserAdmin({
    mutation: useChangeOutcome(
      record,
      () => UNLOCKED,
      () => undefined,
      () => {
        onDone(UNLOCKED);
      },
    ),
  });
  const mounted = useMounted();
  const [error, setError] = useState<DialogError>();
  // A failure of the UI itself, which the router shows (src/router.ts).
  const [uiFailure, setUiFailure] = useState<{ error: unknown }>();
  if (uiFailure !== undefined) {
    throw uiFailure.error;
  }

  // Unlock, which a busy button does not start (src/components/button.tsx).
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
      const presentation = presentChangeFailure(failure);
      if (presentation !== undefined) {
        setError(presentation);
      }
    }
  };

  return (
    <ConfirmationDialog
      isOpen
      onCancel={onClose}
      title={`Unlock ${name}?`}
      action="Unlock"
      onConfirm={() => {
        void confirm();
      }}
      isBusy={change.isPending}
      error={error}
    >
      {unlockConsequence(name)}
    </ConfirmationDialog>
  );
}
