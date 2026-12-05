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
  presentEditProfileFailure,
  userEmailError,
  validationErrorFields,
} from "../../api/errors";
import type {
  AdminUserUpdateRequest,
  UserDirectoryData,
} from "../../api/generated/model";
import { useUpdateUserAdmin } from "../../api/generated/users";
import { Button } from "../../components/button";
import { useChangeOutcome, useMounted } from "../../components/change-outcome";
import { CheckboxField } from "../../components/checkbox";
import { COUNT } from "../../components/count";
import { useDiscardQuestion } from "../../components/discard-question";
import { useFieldErrorFocus } from "../../components/field-error-focus";
import type { MessageRecord } from "../../components/message-area";
import {
  DialogErrorMessage,
  FirstFieldFocus,
  ModalDialog,
  type DialogError,
} from "../../components/modal-dialog";
import { characters } from "../../components/search-combobox";
import { TextField } from "../../components/text-field";
import { displayName } from "../../components/user";
import { useReadAfterUserChange } from "./shared";

// The dialog of Edit profile, from Actions of the page of a user
// (src/routes/user/actions.tsx): the email, the full name, and the bot marker
// of the user, Update User (Admin), PATCH /api/v1/admin/users/{user}
// (Sentinel docs/features/identity/user-management.md, Update User (Admin);
// Bot Accounts).

// The longest full name that Sentinel takes, in characters, as the pinned
// OpenAPI document publishes it (Sentinel docs/api-spec.md, Published Input
// Constraints).
export const FULL_NAME_MAX_LENGTH = 255;

// The members that the dialog edits, in the order of its form.
const MEMBERS = ["email", "full_name", "bot"] as const;
type Member = (typeof MEMBERS)[number];

// What the form holds.
interface ProfileInput {
  email: string;
  fullName: string;
  bot: boolean;
}

function openedInput(user: UserDirectoryData): ProfileInput {
  return { email: user.email, fullName: user.full_name ?? "", bot: user.bot };
}

// The full name that Save gives the user: null for a field empty or of
// whitespace alone, which is no name, and otherwise the name as typed.
function savedFullName(value: string): string | null {
  return value.trim() === "" ? null : value;
}

// The request body: only the members whose value differs from the user as
// the dialog opened (Sentinel docs/api-spec.md, Partial Update Semantics).
// The email is sent as typed, which Sentinel trims and turns to lower case
// (Sentinel docs/features/identity/user-management.md, Update User (Admin)).
// The full name is compared as Save would give it, so that a full name of
// whitespace alone, which is no name, is not sent while the field keeps it.
export function updateBody(
  opened: UserDirectoryData,
  input: ProfileInput,
): AdminUserUpdateRequest {
  const fullName = savedFullName(input.fullName);
  const openedFullName = savedFullName(opened.full_name ?? "");
  return {
    ...(input.email === opened.email ? {} : { email: input.email }),
    ...(fullName === openedFullName ? {} : { full_name: fullName }),
    ...(input.bot === opened.bot ? {} : { bot: input.bot }),
  };
}

// Whether the input differs from the user as the dialog opened: the input
// that leaving the dialog discards.
function changedFrom(opened: ProfileInput, input: ProfileInput): boolean {
  return (
    input.email !== opened.email ||
    input.fullName !== opened.fullName ||
    input.bot !== opened.bot
  );
}

// The errors at the fields, a field without one undefined.
type FieldErrors = Record<"email" | "full_name", string | undefined>;

// The checks before Save sends (docs/behaviors.md, Where Errors Appear): an
// email, which Sentinel requires, and a full name no longer than Sentinel
// takes, counted by code point.
export function checked(input: ProfileInput): FieldErrors {
  return {
    email: input.email.trim() === "" ? "Enter an email." : undefined,
    full_name:
      characters(input.fullName) > FULL_NAME_MAX_LENGTH
        ? `Enter at most ${COUNT.format(FULL_NAME_MAX_LENGTH)} characters.`
        : undefined,
  };
}

// What a submission that failed shows.
interface FormFailure extends FieldErrors {
  form: DialogError | undefined;
}

const NO_FAILURE: FormFailure = {
  email: undefined,
  full_name: undefined,
  form: undefined,
};

// The text of the outcome of a change.
export const PROFILE_CHANGED = "Profile changed.";

interface EditProfileDialogProps {
  // The user as the page shows them as the dialog opens.
  user: UserDirectoryData;
  // Whether the page is the signed-in user's own.
  own: boolean;
  record: MessageRecord;
  onClose: () => void;
  // Tells that Sentinel confirmed the change, while the dialog is on the
  // page, before the reads after it are sent (useChangeOutcome).
  onDone: (text: string) => void;
}

// The dialog of Edit profile (docs/design-system.md, Dialogs; Forms), whose
// content is a form alone, titled such as "Edit the profile of Alice
// Smith", which shows the user as it opened until it closes: Email; Full
// name (optional); and Bot account, a checkbox that stands alone, whose
// meaning says, before Save, that a bot account is never the assignee of a
// Ticket, so that marking it unassigns its Tickets in New, Analysis, and
// Analyzed (Sentinel docs/features/identity/user-management.md, Bot
// Accounts); then Cancel and Save, a primary button. Email takes the focus as
// the dialog opens. Save closes the dialog without a request when the input
// is the one with which it opened; otherwise it checks the email and the
// length of the full name, and sends only the members that changed. An
// email that another user has shows at the email; a field error of a
// VALIDATION_ERROR at its field; every other failure, such as an external
// user, at the top of the form, as a warning when Sentinel did not confirm
// the change (docs/behaviors.md, Where Errors Appear). It asks for no
// confirmation, since another edit reverses it; with changed input, Cancel,
// Escape, and every navigation of the UI ask "Discard changes?" first. While
// the change is in progress, the dialog cannot be closed and its fields are
// read-only.
export function EditProfileDialog({
  user: shown,
  own,
  record,
  onClose,
  onDone,
}: EditProfileDialogProps) {
  const [user] = useState(() => shown);
  const name = displayName(user);
  const readAfter = useReadAfterUserChange(own);
  // Whether the change in progress marks a bot account, which unassigns the
  // user from their Tickets, which the page then reads again too.
  const marksBot = useRef(false);
  const change = useUpdateUserAdmin({
    mutation: useChangeOutcome(
      record,
      () => PROFILE_CHANGED,
      () => {
        readAfter(marksBot.current);
      },
      () => {
        onDone(PROFILE_CHANGED);
      },
      presentEditProfileFailure,
    ),
  });
  const mounted = useMounted();
  const formId = useId();
  const [opened] = useState(() => openedInput(user));
  const [input, setInput] = useState(opened);
  const [failure, setFailure] = useState<FormFailure>(NO_FAILURE);
  // A failure of the UI itself, which the router shows (src/router.ts).
  const [uiFailure, setUiFailure] = useState<{ error: unknown }>();
  const [refs] = useState(() => ({
    email: createRef<HTMLInputElement>(),
    full_name: createRef<HTMLInputElement>(),
  }));
  const busy = change.isPending;
  // After a failure with errors of fields alone, the first of them takes the
  // focus, or its error is announced when it holds the focus already; the
  // error of the form takes it itself (docs/behaviors.md, Accessibility,
  // Announcements). It moves once for each submission that fails.
  const focusPending = useRef(false);
  const { focusField, region } = useFieldErrorFocus(
    failure.email !== undefined || failure.full_name !== undefined,
  );
  useEffect(() => {
    if (!focusPending.current) {
      return;
    }
    focusPending.current = false;
    if (failure.form !== undefined) {
      return;
    }
    const field = (["email", "full_name"] as const).find(
      (each) => failure[each] !== undefined,
    );
    const error = field === undefined ? undefined : failure[field];
    if (field !== undefined && error !== undefined) {
      focusField(refs[field].current, error);
    }
  }, [failure, refs, focusField]);
  const { close, question } = useDiscardQuestion({
    held: changedFrom(opened, input) && !busy,
    consequence: `The profile of ${name} isn't changed.`,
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
    const atEmail = userEmailError(error);
    if (atEmail !== undefined) {
      setFailure({ ...NO_FAILURE, email: atEmail });
      return;
    }
    const { fields, unmatched } = validationErrorFields<Member>(error, MEMBERS);
    const at = (member: Member) =>
      fields.includes(member) ? MESSAGE_INVALID_VALUE : undefined;
    setFailure({
      email: at("email"),
      full_name: at("full_name"),
      // The bot marker is a checkbox, which Sentinel refuses only with a
      // value that the form never sends: its error is one of the form.
      form:
        unmatched || fields.includes("bot")
          ? presentEditProfileFailure(error)
          : undefined,
    });
  };

  const send = async (data: AdminUserUpdateRequest) => {
    marksBot.current = data.bot === true;
    try {
      await change.mutateAsync({ user: user.id, data });
    } catch (failed) {
      if (mounted.current) {
        fail(failed);
      }
    }
  };

  // Enter in a field submits the form also while the change is in progress,
  // so Save guards its submission itself.
  const save = () => {
    if (change.isPending) {
      return;
    }
    const data = updateBody(user, input);
    if (Object.keys(data).length === 0) {
      onClose();
      return;
    }
    const checks = checked(input);
    focusPending.current = true;
    setFailure({ ...checks, form: undefined });
    if (checks.email !== undefined || checks.full_name !== undefined) {
      return;
    }
    void send(data);
  };

  const type = (field: "email" | "fullName", value: string) => {
    const member = field === "email" ? "email" : "full_name";
    if (failure[member] !== undefined) {
      setFailure((current) => ({ ...current, [member]: undefined }));
    }
    setInput((current) => ({ ...current, [field]: value }));
  };

  return (
    <ModalDialog
      isOpen
      onClose={close}
      width="form-only"
      title={`Edit the profile of ${name}`}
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
            Save
          </Button>
          {question}
        </>
      }
    >
      <FirstFieldFocus>
        <Form
          id={formId}
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            save();
          }}
          className="flex flex-col gap-3"
        >
          {failure.form !== undefined && (
            <DialogErrorMessage error={failure.form} />
          )}
          <TextField
            label="Email"
            name="email"
            inputMode="email"
            autoComplete="off"
            description="Sentinel keeps it in lower case."
            value={input.email}
            onChange={(value) => {
              type("email", value);
            }}
            isReadOnly={busy}
            error={failure.email}
            inputRef={refs.email}
          />
          <TextField
            label="Full name"
            name="full_name"
            optional
            autoComplete="off"
            description="Without one, the user shows by their username."
            value={input.fullName}
            onChange={(value) => {
              type("fullName", value);
            }}
            isReadOnly={busy}
            error={failure.full_name}
            inputRef={refs.full_name}
          />
          <CheckboxField
            description="An automation operates the account, not a person. A bot account is never the assignee of a Ticket, so marking it unassigns its Tickets in New, Analysis, and Analyzed."
            isSelected={input.bot}
            onChange={(bot) => {
              setInput((current) => ({ ...current, bot }));
            }}
            isReadOnly={busy}
          >
            Bot account
          </CheckboxField>
          {region}
        </Form>
      </FirstFieldFocus>
    </ModalDialog>
  );
}
