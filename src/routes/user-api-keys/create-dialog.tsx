import {
  CalendarDate,
  getLocalTimeZone,
  toCalendarDate,
  toCalendarDateTime,
  today,
  toZoned,
  type CalendarDateTime,
} from "@internationalized/date";
import { CircleAlert, Copy } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Form } from "react-aria-components";
import {
  apiKeyExpiryError,
  apiKeyNameError,
  isRequestFailure,
  MESSAGE_API_KEY_EXPIRY_PAST,
  MESSAGE_API_KEY_NAME_INVALID,
  MESSAGE_INVALID_VALUE,
  presentChangeFailure,
  validationErrorFields,
} from "../../api/errors";
import { useCreateApiKey } from "../../api/generated/api-keys";
import type { CreatedApiKeyResponse } from "../../api/generated/model";
import { Button } from "../../components/button";
import { useChangeOutcome } from "../../components/change-outcome";
import {
  DateField,
  firstPart,
  UNTYPED,
  type Typed,
} from "../../components/date-field";
import { formatUtcDateTime, timeZoneName } from "../../components/date-time";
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
import { useReadAgain } from "./shared";

// The dialog of Create API key of the tab API keys
// (src/routes/user-api-keys.tsx), with its input, its checks, and the new
// key, which it shows once.

// The API Key Name Rule (Sentinel docs/features/identity/api-key-management.md,
// API Key Name Rule), which Sentinel states only in the description of the
// name, since it applies to the name once Sentinel has trimmed it and turned
// it to lower case (Sentinel docs/api-spec.md, Published Input Constraints):
// 1 to 128 characters, each a lower-case letter, a digit, a dot, an
// underscore, or a hyphen.
export const NAME_MAX_LENGTH = 128;
const NAME_CHARACTERS = /^[a-z0-9._-]*$/;

// The name as Sentinel normalizes it before it checks it: without its
// leading and trailing whitespace, in lower case.
export function normalizedName(value: string): string {
  return value.trim().toLowerCase();
}

// The error of a name that Sentinel would refuse, once normalized as
// Sentinel normalizes it, or null.
export function nameError(value: string): string | null {
  const name = normalizedName(value);
  if (name === "") {
    return "Enter a name.";
  }
  return characters(name) > NAME_MAX_LENGTH || !NAME_CHARACTERS.test(name)
    ? MESSAGE_API_KEY_NAME_INVALID
    : null;
}

// The last day that the expiration takes, the day before the last that
// Sentinel represents, 31 Dec 9999 in UTC, so that every time of the day, in
// every time zone of a browser, is an instant that Sentinel accepts, as the
// Coordinated Release Date of a Ticket takes its last day.
const LAST_DAY = new CalendarDate(9999, 12, 30);

const MESSAGE_INCOMPLETE = "Enter the day, the month, the year, and the time.";
const MESSAGE_TOO_LATE = "Enter a date and time up to 30 Dec 9999, 23:59.";

// The instant of a date and time of the field, in the time zone of the
// browser, in milliseconds since the epoch.
function instantOf(value: CalendarDateTime): number {
  return toZoned(value, getLocalTimeZone()).toDate().getTime();
}

// The value of a complete date and time of the field.
function dateTimeOf(typed: Typed): CalendarDateTime | undefined {
  return typed.kind === "complete"
    ? toCalendarDateTime(typed.value)
    : undefined;
}

// The expiration that the field sends, as Sentinel takes it, an instant in
// UTC, or null without one, which never expires; or the error of the field
// at the instant now, in milliseconds since the epoch (Sentinel
// docs/features/identity/api-key-management.md, Expiration).
export function expirationOf(
  typed: Typed,
  now: number,
): { value: string | null } | { error: string } {
  if (typed.kind === "empty") {
    return { value: null };
  }
  const shown = dateTimeOf(typed);
  if (shown === undefined) {
    return { error: MESSAGE_INCOMPLETE };
  }
  if (toCalendarDate(shown).compare(LAST_DAY) > 0) {
    return { error: MESSAGE_TOO_LATE };
  }
  const instant = instantOf(shown);
  return instant <= now
    ? { error: MESSAGE_API_KEY_EXPIRY_PAST }
    : { value: new Date(instant).toISOString() };
}

interface ExpirationDescriptionProps {
  value: CalendarDateTime | undefined;
  // The instant at which the dialog opened, in milliseconds since the epoch.
  now: number;
}

// The description of the expiration: that a key without one never expires,
// then the time zone of the browser, in which the user enters the date and
// time, named for the date entered, or for the present instant without one,
// and, once the date and the time are complete, the same instant in UTC
// (docs/behaviors.md, Dates and Times, Input).
function ExpirationDescription({ value, now }: ExpirationDescriptionProps) {
  if (value === undefined) {
    return (
      <>
        Without one, the key never expires. In your time zone,{" "}
        {timeZoneName(now)}.
      </>
    );
  }
  const instant = instantOf(value);
  return (
    <>
      In your time zone, {timeZoneName(instant)}:{" "}
      <time dateTime={new Date(instant).toISOString()}>
        {formatUtcDateTime(instant)} UTC
      </time>
      .
    </>
  );
}

// The outcome of a creation that ends after the user left the tab, which
// shows in the message area: the key of a new API key shows only in the
// response of its creation, so it can no longer be shown (Sentinel
// docs/features/identity/api-key-management.md, Key Format and Visibility).
function createdElsewhereText({ data }: CreatedApiKeyResponse): string {
  return `API key ${data.name} created. Its key can't be shown again: revoke it and create another if you need it.`;
}

const FIELDS = ["name", "expires_at"] as const;
type Field = (typeof FIELDS)[number];

// What a submission that failed shows: the errors of its fields, and the
// error at the top of the form, or undefined.
interface FormFailure {
  fields: Partial<Record<Field, string>>;
  form: DialogError | undefined;
}

const NO_FAILURE: FormFailure = { fields: {}, form: undefined };

// What Copy shows after it: that the key is on the clipboard, or that the
// browser did not let it put it there, with a new key for each press, so
// that the same words are announced again.
type Copied = { key: number; done: boolean } | undefined;

interface NewKeyProps {
  // The name of the key, as Sentinel returns it, and the key itself.
  name: string;
  secret: string;
}

// The new key, which Sentinel returns only in the response of its creation
// (Sentinel docs/features/identity/api-key-management.md, Key Format and
// Visibility): what the key is for, in fg-muted; the key in monospace, which
// the user can select and copy, in a box on surface-2 with a border line and
// a 6 px radius, breaking where it is longer than its line; then Copy, a
// secondary button 40 px high with copy, which puts it on the clipboard, and
// what Copy did, in text-13, which a status region of the dialog announces.
// The dialog takes the focus itself as the key shows, in place of Create API
// key, which leaves with the form, so that the key is read first
// (docs/behaviors.md, Accessibility, Focus after an action).
function NewKey({ name, secret }: NewKeyProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState<Copied>();
  useEffect(() => {
    ref.current?.closest<HTMLElement>('[role="dialog"]')?.focus();
  }, []);
  const copy = async () => {
    let done = true;
    try {
      await navigator.clipboard.writeText(secret);
    } catch {
      done = false;
    }
    setCopied((current) => ({ key: (current?.key ?? 0) + 1, done }));
  };
  return (
    <div ref={ref} className="flex flex-col gap-3">
      <p className="text-fg-muted">
        {`The key of ${name}. Copy it now and keep it safe: Sentinel shows it only this once.`}
      </p>
      <code className="rounded-md border border-border bg-surface-2 px-3 py-2 font-mono text-14 wrap-anywhere select-all">
        {secret}
      </code>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button
          icon={Copy}
          size="large"
          onPress={() => {
            void copy();
          }}
        >
          Copy
        </Button>
        <output className="block text-13">
          {copied?.done === true && (
            <span key={copied.key} className="text-fg-muted">
              Copied.
            </span>
          )}
          {copied?.done === false && (
            <span
              key={copied.key}
              className="flex gap-1.5 font-medium text-danger-on-soft"
            >
              <CircleAlert aria-hidden className="mt-0.75 size-3.5 shrink-0" />
              {"The key couldn't be copied. Select it and copy it yourself."}
            </span>
          )}
        </output>
      </div>
    </div>
  );
}

interface CreateDialogProps {
  record: MessageRecord;
  onClose: () => void;
}

// Create API key, Create API Key, POST /api/v1/api-keys, for the signed-in
// user's own keys (Sentinel docs/features/identity/api-key-management.md,
// Create API Key), in a dialog with a form (docs/design-system.md, Dialogs;
// Forms): Name, which takes the focus as the dialog opens, and Expiration,
// optional, a date and time field. The form checks before sending the name
// as Sentinel normalizes it, and that the expiration is complete and in the
// future, up to the last day that the field takes. A name that Sentinel
// refuses, 422 AUTH_API_KEY_NAME_INVALID, or that another key of the user
// that is not revoked has, 409 AUTH_API_KEY_NAME_CONFLICT, shows at the name;
// an expiration that is no longer in the future as Sentinel creates the key,
// 400 AUTH_API_KEY_INVALID_EXPIRY, at the expiration; a field error of a
// VALIDATION_ERROR at its field; every other failure at the top of the form,
// as a warning when Sentinel did not confirm the change (docs/behaviors.md,
// Where Errors Appear). With input that the user changed, Cancel, Escape,
// and every navigation of the UI ask "Discard changes?" first
// (docs/behaviors.md, Confirmation). Once Sentinel has created the key, the
// dialog shows it, at most 400 px wide, as a dialog that only shows values
// is (docs/design-system.md, Dialogs), with Copy, and Close, which closes it
// without a question, as every navigation that leaves the tab does: the key
// leaves the page with the dialog, and the UI keeps it nowhere else.
// The tab then reads the keys again, whatever the outcome
// (useChangeOutcome); a creation that ends after the user left the tab shows
// its outcome in the message area, which says that the key can't be shown
// again.
export function CreateDialog({ record, onClose }: CreateDialogProps) {
  const readAgain = useReadAgain();
  const create = useCreateApiKey({
    mutation: useChangeOutcome(record, createdElsewhereText, readAgain),
  });
  const formId = useId();
  const [name, setName] = useState("");
  const [typed, setTyped] = useState<Typed>(UNTYPED);
  const [now] = useState(() => Date.now());
  const [failure, setFailure] = useState<FormFailure>(NO_FAILURE);
  // A failure of the UI itself, which the router shows (src/router.ts).
  const [uiFailure, setUiFailure] = useState<{ error: unknown }>();
  const nameRef = useRef<HTMLInputElement>(null);
  const group = useRef<HTMLDivElement>(null);
  const busy = create.isPending;
  const created = create.data?.data;
  const { focusField, formRef, region } = useFieldErrorFocus();
  // After a failure with errors of fields alone, the first of them takes the
  // focus, the expiration on its first part unless one of its parts holds it
  // already, as after Enter in it, or its error is announced when it holds
  // the focus already (docs/behaviors.md, Accessibility, Announcements).
  useEffect(() => {
    if (failure.form !== undefined) {
      return;
    }
    const field = FIELDS.find((each) => failure.fields[each] !== undefined);
    const error = field === undefined ? undefined : failure.fields[field];
    if (field === undefined || error === undefined) {
      return;
    }
    if (field === "name") {
      focusField(nameRef.current, error);
      return;
    }
    const active = document.activeElement;
    focusField(
      active instanceof HTMLElement && group.current?.contains(active)
        ? active
        : firstPart(group.current),
      error,
    );
  }, [failure, focusField]);
  const { close, question } = useDiscardQuestion({
    held: created === undefined && (name !== "" || typed.edited) && !busy,
    consequence: "The API key that you entered isn't created.",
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
    const atName = apiKeyNameError(error);
    const atExpiration = apiKeyExpiryError(error);
    if (atName !== undefined || atExpiration !== undefined) {
      setFailure({
        fields: { name: atName, expires_at: atExpiration },
        form: undefined,
      });
      return;
    }
    const { fields, unmatched } = validationErrorFields(error, FIELDS);
    const presentation = unmatched ? presentChangeFailure(error) : undefined;
    setFailure({
      fields: Object.fromEntries(
        fields.map((field) => [field, MESSAGE_INVALID_VALUE]),
      ),
      form:
        presentation === undefined
          ? undefined
          : {
              message: presentation.message,
              reference: presentation.reference,
              unconfirmed: presentation.unconfirmed,
            },
    });
  };

  const submit = async () => {
    if (busy) {
      return;
    }
    const expiration = expirationOf(typed, Date.now());
    if ("error" in expiration) {
      setFailure({ fields: { expires_at: expiration.error }, form: undefined });
      return;
    }
    setFailure(NO_FAILURE);
    try {
      await create.mutateAsync({
        data: { name, expires_at: expiration.value },
      });
    } catch (error) {
      fail(error);
    }
  };

  if (created !== undefined) {
    return (
      <ModalDialog
        isOpen
        onClose={onClose}
        width="confirmation"
        title="API key created"
        buttons={
          <Button size="large" onPress={onClose}>
            Close
          </Button>
        }
      >
        <NewKey name={created.name} secret={created.key} />
      </ModalDialog>
    );
  }

  return (
    <ModalDialog
      isOpen
      onClose={close}
      width="form-only"
      title="Create API key"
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
            Create API key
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
            void submit();
          }}
          validationErrors={
            failure.fields.name === undefined
              ? {}
              : { name: failure.fields.name }
          }
          ref={formRef}
          className="flex flex-col gap-3"
        >
          {failure.form !== undefined && (
            <DialogErrorMessage error={failure.form} />
          )}
          <TextField
            label="Name"
            name="name"
            autoComplete="off"
            isRequired
            description="Letters, digits, dots, hyphens, and underscores, such as ci.production. Sentinel keeps it in lower case."
            value={name}
            onChange={setName}
            validate={nameError}
            inputRef={nameRef}
          />
          <DateField
            label="Expiration"
            optional
            look="form"
            granularity="minute"
            initial={null}
            description={
              <ExpirationDescription value={dateTimeOf(typed)} now={now} />
            }
            error={failure.fields.expires_at}
            first={today(getLocalTimeZone())}
            last={LAST_DAY}
            isReadOnly={busy}
            groupRef={group}
            onTyped={setTyped}
            onEdit={() => {
              if (failure.fields.expires_at !== undefined) {
                setFailure((current) => ({
                  ...current,
                  fields: { ...current.fields, expires_at: undefined },
                }));
              }
            }}
            onEnter={() => {
              void submit();
            }}
          />
          {region}
        </Form>
      </FirstFieldFocus>
    </ModalDialog>
  );
}
