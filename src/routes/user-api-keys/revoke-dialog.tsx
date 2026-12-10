import { useState } from "react";
import { isRequestFailure, presentChangeFailure } from "../../api/errors";
import {
  useRevokeApiKey,
  useRevokeMyApiKey,
} from "../../api/generated/api-keys";
import type { ApiKeyData } from "../../api/generated/model";
import {
  closeOnAnswer,
  useChangeOutcome,
} from "../../components/change-outcome";
import type { MessageRecord } from "../../components/message-area";
import {
  ConfirmationDialog,
  type DialogError,
} from "../../components/modal-dialog";
import { REVOKE, useReadAgain } from "./shared";

// The confirmation of Revoke of the tab API keys
// (src/routes/user-api-keys.tsx).

interface RevokeDialogProps {
  apiKey: ApiKeyData;
  // Whether the key is the signed-in user's own, which Revoke My API Key
  // revokes, or another user's, which Revoke API Key revokes.
  own: boolean;
  record: MessageRecord;
  onClose: () => void;
  onDone: (text: string) => void;
}

// Revoke, which asks for confirmation, since it cannot be undone in the UI
// (docs/behaviors.md, Confirmation): its question names the key, such as
// "Revoke API key ci.production?", with its consequence, which for an
// expired key, which no script can use any more, is that its name becomes
// free (Sentinel docs/features/identity/api-key-management.md, API Key Name
// Rule), and Revoke API key, a danger button, revokes it, with Revoke My API
// Key, POST /api/v1/api-keys/{key_id}/revoke, on the signed-in user's own page,
// and with Revoke API Key, POST /api/v1/admin/api-keys/{key_id}/revoke, on
// the page of another user (Sentinel
// docs/features/identity/api-key-management.md, Revoke My API Key; Revoke
// API Key). Its error shows at the top of the confirmation, which stays open;
// once Sentinel confirms it, also for a key that another revocation revoked
// meanwhile, which Sentinel answers as the first, the confirmation closes.
export function RevokeDialog({
  apiKey,
  own,
  record,
  onClose,
  onDone,
}: RevokeDialogProps) {
  const revoked = `API key ${apiKey.name} revoked.`;
  const readAgain = useReadAgain();
  const options = {
    mutation: useChangeOutcome(record, () => revoked, readAgain),
  };
  const revokeMine = useRevokeMyApiKey(options);
  const revokeAny = useRevokeApiKey(options);
  const revoke = own ? revokeMine : revokeAny;
  const [error, setError] = useState<DialogError>();
  // A failure of the UI itself, which the router shows (src/router.ts).
  const [uiFailure, setUiFailure] = useState<{ error: unknown }>();
  if (uiFailure !== undefined) {
    throw uiFailure.error;
  }
  const confirm = async () => {
    setError(undefined);
    try {
      await revoke.mutateAsync({ keyId: apiKey.id });
      closeOnAnswer(() => {
        onDone(revoked);
      });
    } catch (failure) {
      if (!isRequestFailure(failure)) {
        setUiFailure({ error: failure });
        return;
      }
      const presentation = presentChangeFailure(failure);
      if (presentation !== undefined) {
        setError({
          message: presentation.message,
          reference: presentation.reference,
          unconfirmed: presentation.unconfirmed,
        });
      }
    }
  };
  return (
    <ConfirmationDialog
      isOpen
      onCancel={onClose}
      title={`${REVOKE} ${apiKey.name}?`}
      action={REVOKE}
      onConfirm={() => {
        void confirm();
      }}
      isBusy={revoke.isPending}
      error={error}
    >
      {apiKey.status === "expired"
        ? "No script can use this key any more, since it has expired. Once revoked, its name is free for a new key. This can't be undone."
        : "Scripts that use this key stop working at once. This can't be undone."}
    </ConfirmationDialog>
  );
}
