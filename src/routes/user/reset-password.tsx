import {
  createRef,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Form } from "react-aria-components";
import {
  isRequestFailure,
  MESSAGE_INVALID_VALUE,
  MESSAGE_PASSWORD_LENGTH,
  passwordPolicyError,
  presentResetPasswordFailure,
  validationErrorFields,
} from "../../api/errors";
import type { UserDirectoryData } from "../../api/generated/model";
import { useResetUserPasswordAdmin } from "../../api/generated/users";
import { Button } from "../../components/button";
import { useChangeOutcome, useMounted } from "../../components/change-outcome";
import { useDiscardQuestion } from "../../components/discard-question";
import { useFieldErrorFocus } from "../../components/field-error-focus";
import type { MessageRecord } from "../../components/message-area";
import {
  ConfirmationDialog,
  DialogErrorMessage,
  FirstFieldFocus,
  ModalDialog,
  type DialogError,
} from "../../components/modal-dialog";
import { characters } from "../../components/search-combobox";
import { PasswordField } from "../../components/text-field";
import { displayName } from "../../components/user";
import { useReadAfterUserChange } from "./shared";

// The dialog of Reset password, from Actions of the page of a user
// (src/routes/user/actions.tsx): a new password for a local user, Reset User
// Password, POST /api/v1/admin/users/{user}/password (Sentinel
// docs/features/identity/user-management.md, Reset User Password; Sentinel
// docs/features/identity/local-authentication.md, Admin Password Reset).

// The shortest and the longest password that Sentinel takes, in characters,
// as the pinned OpenAPI document publishes them (Sentinel
// docs/features/identity/local-authentication.md, Password validation;
// Sentinel docs/api-spec.md, Published Input Constraints).
export const PASSWORD_MIN_LENGTH = 16;
export const PASSWORD_MAX_LENGTH = 128;

// What the form holds.
interface PasswordInput {
  password: string;
  confirmation: string;
}

const EMPTY_INPUT: PasswordInput = { password: "", confirmation: "" };

// The errors at the fields, a field without one undefined.
type FieldErrors = Record<keyof PasswordInput, string | undefined>;

// The checks before the form asks for confirmation (docs/behaviors.md,
// Where Errors Appear): a password of 16 to 128 characters, counted by code
// point as Sentinel counts them, and the same password in both fields, so
// that a typing error does not become the password that the administrator
// gives the user.
export function checked({
  password,
  confirmation,
}: PasswordInput): FieldErrors {
  const length = characters(password);
  let atPassword: string | undefined;
  if (password === "") {
    atPassword = "Enter a password.";
  } else if (length < PASSWORD_MIN_LENGTH || length > PASSWORD_MAX_LENGTH) {
    atPassword = MESSAGE_PASSWORD_LENGTH;
  }
  let atConfirmation: string | undefined;
  if (confirmation === "") {
    atConfirmation = "Enter the password again.";
  } else if (confirmation !== password) {
    atConfirmation = "The passwords don't match.";
  }
  return { password: atPassword, confirmation: atConfirmation };
}

// What a submission that failed shows.
interface FormFailure extends FieldErrors {
  form: DialogError | undefined;
}

const NO_FAILURE: FormFailure = {
  password: undefined,
  confirmation: undefined,
  form: undefined,
};

// The text of the outcome of a reset: of an active user, whose sessions it
// ends, and of an inactive user, who has none and signs in with the new
// password once reactivated (Sentinel docs/features/identity/user-service.md,
// Inactive User Management Principle).
export const PASSWORD_RESET =
  "Password reset. The account's sessions have ended.";
export const PASSWORD_RESET_INACTIVE =
  "Password reset. It works once the account is reactivated.";

// The confirmation of a reset (docs/behaviors.md, Confirmation): its title
// and its consequence, which says that it cannot be undone. A reset ends
// every session of an active user, the caller's own included when the user
// is the signed-in user, and revokes no API key (Sentinel
// docs/features/identity/local-authentication.md, Security Considerations,
// Session invalidation on password change; Password reset does not revoke API
// keys); an inactive user has neither, since their deactivation ended their
// sessions and revoked their keys, and signs in with the new password once
// reactivated (Sentinel docs/features/identity/user-service.md,
// deactivate_user(); Inactive User Management Principle).
export function resetConfirmation(name: string, own: boolean, active: boolean) {
  if (own) {
    return {
      title: "Reset your password?",
      consequence:
        "Your sessions end at once, this one included: Sentinel then asks you to sign in again, with the new password. Your API keys keep working. This can't be undone.",
    };
  }
  return {
    title: `Reset the password of ${name}?`,
    consequence: active
      ? `The sessions of ${name} end at once, and their current password stops working. Their API keys keep working. This can't be undone.`
      : `The current password of ${name} stops working. ${name} is inactive, so the new one works once they're reactivated. This can't be undone.`,
  };
}

interface ResetPasswordDialogProps {
  // The user as the page shows them as the dialog opens.
  user: UserDirectoryData;
  // Whether the user is the signed-in user.
  own: boolean;
  record: MessageRecord;
  onClose: () => void;
  // Tells that Sentinel confirmed the change, while the dialog is on the
  // page, before the reads after it are sent (useChangeOutcome).
  onDone: (text: string) => void;
}

// The dialog of Reset password (docs/design-system.md, Dialogs; Forms), whose
// content is a form alone, titled such as "Reset the password of Alice
// Smith", or "Reset your password" on the signed-in user's own page: New
// password, which takes the focus as the dialog opens, and Confirm new
// password, each the field of a new password with its show button; then
// Cancel and Reset password, a primary button. Reset password checks the
// length of the password and that both fields match, then asks for
// confirmation, since a reset cannot be undone (docs/behaviors.md,
// Confirmation), and on the signed-in user's own page says that this session
// ends too. A password outside Sentinel's policy shows at New password; a
// field error of a VALIDATION_ERROR at New password; every other failure,
// such as an external user, at the top of the form, as a warning when
// Sentinel did not confirm the change (docs/behaviors.md, Where Errors
// Appear). With a field that holds text, Cancel, Escape, and every
// navigation of the UI ask "Discard changes?" first. While the change is in
// progress, the dialog cannot be closed and its fields are read-only.
export function ResetPasswordDialog({
  user: shown,
  own,
  record,
  onClose,
  onDone,
}: ResetPasswordDialogProps) {
  const [user] = useState(() => shown);
  const name = displayName(user);
  const outcomeText = user.active ? PASSWORD_RESET : PASSWORD_RESET_INACTIVE;
  const readAfter = useReadAfterUserChange();
  const change = useResetUserPasswordAdmin({
    mutation: useChangeOutcome(
      record,
      () => outcomeText,
      readAfter,
      () => {
        onDone(outcomeText);
      },
      presentResetPasswordFailure,
    ),
  });
  const mounted = useMounted();
  const formId = useId();
  const [input, setInput] = useState<PasswordInput>(EMPTY_INPUT);
  const [failure, setFailure] = useState<FormFailure>(NO_FAILURE);
  // Whether the confirmation is open. It stays on the page once it has
  // opened, so that React Aria returns the focus as it closes, before the
  // dialog itself closes once Sentinel confirms the change.
  const [confirming, setConfirming] = useState<boolean>();
  // A failure of the UI itself, which the router shows (src/router.ts).
  const [uiFailure, setUiFailure] = useState<{ error: unknown }>();
  const [refs] = useState(() => ({
    password: createRef<HTMLInputElement>(),
    confirmation: createRef<HTMLInputElement>(),
  }));
  const busy = change.isPending;
  // After a failure with errors of fields alone, the first of them takes the
  // focus, or its error is announced when it holds the focus already; the
  // error of the form takes it itself (docs/behaviors.md, Accessibility,
  // Announcements). It moves once for each submission that fails.
  const focusPending = useRef(false);
  const { focusField, region } = useFieldErrorFocus(
    failure.password !== undefined || failure.confirmation !== undefined,
  );
  useEffect(() => {
    if (!focusPending.current) {
      return;
    }
    focusPending.current = false;
    if (failure.form !== undefined) {
      return;
    }
    const field = (["password", "confirmation"] as const).find(
      (each) => failure[each] !== undefined,
    );
    const error = field === undefined ? undefined : failure[field];
    if (field !== undefined && error !== undefined) {
      focusField(refs[field].current, error);
    }
  }, [failure, refs, focusField]);
  const { close, question } = useDiscardQuestion({
    held: (input.password !== "" || input.confirmation !== "") && !busy,
    consequence: own
      ? "Your password isn't reset."
      : `The password of ${name} isn't reset.`,
    onDiscard: onClose,
  });
  if (uiFailure !== undefined) {
    throw uiFailure.error;
  }

  const fail = (error: unknown) => {
    if (!isRequestFailure(error)) {
      setUiFailure({ error });
      return;
    }
    focusPending.current = true;
    const atPassword = passwordPolicyError(error);
    if (atPassword !== undefined) {
      setFailure({ ...NO_FAILURE, password: atPassword });
      return;
    }
    const { fields, unmatched } = validationErrorFields(error, [
      "password",
    ] as const);
    setFailure({
      password: fields.includes("password") ? MESSAGE_INVALID_VALUE : undefined,
      confirmation: undefined,
      form: unmatched ? presentResetPasswordFailure(error) : undefined,
    });
  };

  const send = async () => {
    setFailure(NO_FAILURE);
    try {
      await change.mutateAsync({
        user: user.id,
        data: { password: input.password },
      });
    } catch (failed) {
      if (mounted.current) {
        fail(failed);
      }
    }
  };

  // Reset password, which a busy submit button does not start: the form has
  // more than one field, so Enter in one does not submit it then
  // (src/components/button.tsx).
  const submit = () => {
    const checks = checked(input);
    focusPending.current = true;
    setFailure({ ...checks, form: undefined });
    if (checks.password !== undefined || checks.confirmation !== undefined) {
      return;
    }
    setConfirming(true);
  };

  const type = (field: keyof PasswordInput, value: string) => {
    if (failure[field] !== undefined) {
      setFailure((current) => ({ ...current, [field]: undefined }));
    }
    setInput((current) => ({ ...current, [field]: value }));
  };

  const { title, consequence } = resetConfirmation(name, own, user.active);
  return (
    <ModalDialog
      isOpen
      onClose={close}
      width="form-only"
      title={own ? "Reset your password" : `Reset the password of ${name}`}
      closable={!busy}
      buttons={
        <>
          <Button size="large" isDisabled={busy} onPress={close}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="large"
            isBusy={busy}
          >
            Reset password
          </Button>
          {question}
          {confirming !== undefined && (
            <ConfirmationDialog
              isOpen={confirming}
              onCancel={() => {
                setConfirming(false);
              }}
              title={title}
              action="Reset password"
              onConfirm={() => {
                setConfirming(false);
                void send();
              }}
              isBusy={false}
              error={undefined}
            >
              {consequence}
            </ConfirmationDialog>
          )}
        </>
      }
    >
      <FirstFieldFocus>
        <Form
          id={formId}
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            submit();
          }}
          className="flex flex-col gap-3"
        >
          {failure.form !== undefined && (
            <DialogErrorMessage error={failure.form} />
          )}
          {/* The account of the password, hidden, so that a password manager
              keeps the new password under the user whose password it is
              rather than under the signed-in user (docs/design-system.md,
              Forms). It takes no input and sends nothing. */}
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={user.username}
            readOnly
            hidden
          />
          <PasswordField
            label="New password"
            name="password"
            holds="new password"
            description={
              own
                ? `${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`
                : `${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters. Sentinel doesn't send it to ${name}: give it to them yourself.`
            }
            value={input.password}
            onChange={(value) => {
              type("password", value);
            }}
            isReadOnly={busy}
            error={failure.password}
            inputRef={refs.password}
          />
          <PasswordField
            label="Confirm new password"
            name="confirmation"
            holds="confirmed password"
            value={input.confirmation}
            onChange={(value) => {
              type("confirmation", value);
            }}
            isReadOnly={busy}
            error={failure.confirmation}
            inputRef={refs.confirmation}
          />
          {region}
        </Form>
      </FirstFieldFocus>
    </ModalDialog>
  );
}
