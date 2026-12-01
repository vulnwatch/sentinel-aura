import { Pencil } from "lucide-react";
import {
  createRef,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Form } from "react-aria-components";
import {
  isRequestFailure,
  MESSAGE_INVALID_VALUE,
  presentChangeFailure,
  validationErrorFields,
} from "../../api/errors";
import type {
  CVEDetail,
  TicketDetail,
  TicketUpdateRequest,
} from "../../api/generated/model";
import { useGetTicket, useUpdateTicket } from "../../api/generated/tickets";
import { AbsentValue } from "../../components/absent-value";
import { Button } from "../../components/button";
import {
  useChangeOutcome,
  useMounted,
  useOutcomeAfterRead,
} from "../../components/change-outcome";
import { CheckboxField } from "../../components/checkbox";
import { ClampedText } from "../../components/clamped-text";
import { useDiscardQuestion } from "../../components/discard-question";
import { useFieldErrorFocus } from "../../components/field-error-focus";
import { IconButton } from "../../components/icon-button";
import type { MessageRecord } from "../../components/message-area";
import {
  DialogErrorMessage,
  FirstFieldFocus,
  ModalDialog,
  type DialogError,
} from "../../components/modal-dialog";
import { FocusHandOff } from "../../components/screen-heading";
import { TextAreaField, TextField } from "../../components/text-field";
import {
  textLengthError,
  writtenText,
  type TicketTextMember,
} from "../../components/ticket-text";
import { useSignedInUser } from "../../session-gate";
import { ticketRecord } from "../ticket";
import { useReadAfterTicketChange } from "./shared";

// The Ticket's own title and description, and their change from the first
// part of Overview (src/routes/ticket-overview/description.tsx), Edit title
// and description, Update Ticket, PATCH /api/v1/tickets/{ticket_id}, for a
// user who holds triage_ticket (docs/screens/ticket.md, Actions; Sentinel
// docs/features/tickets/tickets.md, Title and Description; Update Ticket).

// The members that the dialog edits, in the order of its form.
const MEMBERS = ["title", "description"] as const;

// The words of each member: the label of its field, its noun, and its absent
// value, the words of the part (docs/screens/ticket.md, Content, Title and
// description).
const WORDS: Record<
  TicketTextMember,
  { label: string; noun: string; absent: string }
> = {
  title: { label: "Title", noun: "title", absent: "No title" },
  description: {
    label: "Description",
    noun: "description",
    absent: "No description.",
  },
};

// What the form holds for a member: the text of its field, and, for a
// Ticket with a CVE, whether its checkbox gives the Ticket the text of the
// CVE instead, which disables the field.
interface MemberInput {
  text: string;
  useCve: boolean;
}

type TextInput = Record<TicketTextMember, MemberInput>;

// The input with which the dialog opens: each field holds the Ticket's own
// text, or nothing, never the text of its CVE, which saved unchanged would
// become the Ticket's own without anyone deciding it; and each checkbox is
// checked when the Ticket has no text of its own.
function openedInput(ticket: TicketDetail): TextInput {
  const memberInput = (own: string | null): MemberInput => ({
    text: own ?? "",
    useCve: ticket.cve !== null && own === null,
  });
  return {
    title: memberInput(ticket.title),
    description: memberInput(ticket.description),
  };
}

// Whether a text or a checkbox differs from those with which the dialog
// opened: the input that leaving the dialog discards, and that Save sends.
function changedFrom(opened: TextInput, input: TextInput): boolean {
  return MEMBERS.some(
    (member) =>
      input[member].text !== opened[member].text ||
      input[member].useCve !== opened[member].useCve,
  );
}

// The errors at the fields, a field without one undefined.
type FieldErrors = Record<TicketTextMember, string | undefined>;

// The checks of each text that the user writes, its field enabled, before
// it is sent (docs/behaviors.md, Where Errors Appear): a text empty or of
// whitespace alone, which Sentinel does not take, names the checkbox of a
// Ticket with a CVE; without a CVE, the form requires a title, as Create
// Ticket does, although Sentinel takes a Ticket without one, and an empty
// Description is no description; and each length, as the pinned OpenAPI
// document publishes it (Sentinel docs/api-spec.md, Published Input
// Constraints).
function checked(input: TextInput, cve: CVEDetail | null): FieldErrors {
  const check = (member: TicketTextMember) => {
    const { text, useCve } = input[member];
    if (useCve) {
      return undefined;
    }
    if (writtenText(text) !== undefined) {
      return textLengthError(member, text);
    }
    const { noun } = WORDS[member];
    if (cve !== null) {
      return `Enter a ${noun}, or use the ${noun} of ${cve.cve_id}.`;
    }
    return member === "title" ? "Enter a title." : undefined;
  };
  return { title: check("title"), description: check("description") };
}

// The value that Save gives a member: null for a checked checkbox, which
// gives the Ticket back to the text of its CVE, and for a Description empty
// or of whitespace alone of a Ticket without a CVE, which is no description;
// otherwise the text as typed, which Sentinel stores without trimming it
// (Sentinel docs/features/tickets/tickets.md, Title and Description). Never
// the text of the CVE.
function savedValue({ text, useCve }: MemberInput): string | null {
  return useCve ? null : (writtenText(text) ?? null);
}

// The request body: only the members whose value differs from the Ticket as
// the dialog opened (Sentinel docs/api-spec.md, Partial Update Semantics).
function updateBody(
  opened: TicketDetail,
  input: TextInput,
): TicketUpdateRequest {
  const title = savedValue(input.title);
  const description = savedValue(input.description);
  return {
    ...(title === opened.title ? {} : { title }),
    ...(description === opened.description ? {} : { description }),
  };
}

// The outcome of a change, which names what the request sent.
function changedText(body: TicketUpdateRequest): string {
  if (body.title !== undefined && body.description !== undefined) {
    return "Title and description changed.";
  }
  return body.title === undefined ? "Description changed." : "Title changed.";
}

// The line below a field whose checkbox is checked, which says what Save does
// with the text of the Ticket as the dialog opened: on a Ticket that opened
// with a text of its own, that Save removes it, whatever the field holds,
// such as "Save removes SNTL-31's own title."; on a Ticket that opened
// without one, that Save does not keep a text other than whitespace typed in
// the field, "Save doesn't keep the typed title."; otherwise none. It names
// the Ticket's own text or the typed one rather than "this", since assistive
// technologies read it right after the text of the CVE, in the description
// of the checkbox (docs/design-system.md, Forms).
function saveLine(
  member: TicketTextMember,
  { text, useCve }: MemberInput,
  opened: TicketDetail,
): string | undefined {
  if (!useCve) {
    return undefined;
  }
  const { noun } = WORDS[member];
  if (opened[member] !== null) {
    return `Save removes ${opened.ticket_id}'s own ${noun}.`;
  }
  return writtenText(text) === undefined
    ? undefined
    : `Save doesn't keep the typed ${noun}.`;
}

// What a submission that failed shows: the error of each field, and the
// error at the top of the form, a new object for each failure, so that each
// shows again.
interface FormFailure extends FieldErrors {
  form: DialogError | undefined;
}

const NO_FAILURE: FormFailure = {
  title: undefined,
  description: undefined,
  form: undefined,
};

// An announcement of the form's own status region, with a key that changes
// with each, so that the same text is announced again.
interface Notice {
  key: number;
  text: string;
}

// An identifier, such as a CVE ID, which does not break at its hyphen at the
// end of a line.
function Unbroken({ children }: { children: string }) {
  return <span className="whitespace-nowrap">{children}</span>;
}

interface CveChoiceProps {
  member: TicketTextMember;
  cve: CVEDetail;
  isSelected: boolean;
  // The id of the line below the field that says what Save does with the
  // Ticket's own text or a typed one, while it shows (saveLine).
  lineId: string | undefined;
  isReadOnly: boolean;
  onChange: (selected: boolean) => void;
}

// The checkbox that gives the Ticket the text of its CVE in place of the
// text of the field before it (docs/design-system.md, Forms), such as "Use
// the title of CVE-2099-0027": a checkbox that stands alone whose meaning is
// the text of the CVE, read-only, in text-15, fg, its title as plain text
// that breaks a word longer than its line anywhere, its description cut to
// its first four lines with Show more, which does not describe the checkbox
// (docs/design-system.md, Main Content), or "No title" or "No description."
// in fg-muted for a CVE without it. It is read with the line below the
// field too, while that line shows.
function CveChoice({
  member,
  cve,
  isSelected,
  lineId,
  isReadOnly,
  onChange,
}: CveChoiceProps) {
  const textId = useId();
  const { noun, absent } = WORDS[member];
  const text = cve[member];
  let meaning: ReactNode;
  if (text === null) {
    meaning = <AbsentValue name={absent} />;
  } else if (member === "title") {
    meaning = <span className="wrap-anywhere">{text}</span>;
  } else {
    meaning = <ClampedText id={textId}>{text}</ClampedText>;
  }
  return (
    <CheckboxField
      description={meaning}
      descriptionLook="value"
      descriptionTextId={
        text !== null && member === "description" ? textId : undefined
      }
      alsoDescribedBy={lineId}
      isSelected={isSelected}
      onChange={onChange}
      isReadOnly={isReadOnly}
    >
      <span>
        Use the {noun} of <Unbroken>{cve.cve_id}</Unbroken>
      </span>
    </CheckboxField>
  );
}

interface EditTextDialogProps {
  // The Ticket as the screen shows it as the dialog opens.
  ticket: TicketDetail;
  record: MessageRecord;
  onClose: () => void;
  // Tells that Sentinel confirmed the change, with the text of its outcome,
  // while the dialog is on the page, before the reads after it are sent
  // (useChangeOutcome).
  onDone: (text: string) => void;
}

// The dialog of Edit title and description (docs/design-system.md, Dialogs;
// Forms), at most 560 px wide, titled such as "Edit the title and the
// description of SNTL-31", which shows the Ticket as it opened until it
// closes, so that a read does not change its fields under the user: what a
// text written here does, in fg-muted; then Title and Description, each
// followed, for a Ticket with a CVE, by the checkbox that gives the Ticket
// the text of its CVE instead, which disables the field, or, without a CVE,
// Title required and Description optional; then Cancel and Save, a primary
// button. The first field that is not disabled takes the focus as the
// dialog opens: Title, or its checkbox while it disables Title. A checkbox
// that the user checks shows below the field what Save does with the
// Ticket's own text, or with a text typed on a Ticket that opened without
// one, which the form announces (saveLine). Save checks the
// texts that the user writes; with the texts and the checkboxes with which
// the dialog opened, or nothing to change, it closes without a request. A
// check and a field error of a VALIDATION_ERROR show at their field, the
// first of which takes the focus, or announces it when it holds the focus
// already, until its input changes or its checkbox is checked; every other
// failure shows at the top of the form, which takes the focus, in the
// presentation of a change, as a warning when Sentinel did not confirm it
// (docs/behaviors.md, Where Errors Appear; Retries and Unconfirmed Changes);
// the screen handles no code of Update Ticket specifically, which has none
// of its own. It asks for no confirmation; with a text or a checkbox other
// than those with which it opened, Cancel, Escape, and every navigation of
// the UI ask "Discard changes?" first. While the change is in progress, the
// dialog cannot be closed and the fields and the checkboxes are read-only.
function EditTextDialog({
  ticket: shown,
  record,
  onClose,
  onDone,
}: EditTextDialogProps) {
  const [ticket] = useState(() => shown);
  const ticketId = ticket.ticket_id;
  const cve = ticket.cve;
  const readAgain = useReadAfterTicketChange(ticketId);
  // The outcome of the change in progress, which names what it sends, also
  // in the message area once the user has left the tab.
  const sent = useRef("");
  const change = useUpdateTicket({
    mutation: useChangeOutcome(
      record,
      () => sent.current,
      readAgain,
      () => {
        onDone(sent.current);
      },
    ),
  });
  const mounted = useMounted();
  const formId = useId();
  const lineIds = { title: useId(), description: useId() };
  const [opened] = useState(() => openedInput(ticket));
  const [input, setInput] = useState(opened);
  const [failure, setFailure] = useState<FormFailure>(NO_FAILURE);
  const [notice, setNotice] = useState<Notice>();
  // A failure of the UI itself, which the router shows (src/router.ts).
  const [uiFailure, setUiFailure] = useState<{ error: unknown }>();
  const [refs] = useState(() => ({
    title: createRef<HTMLInputElement>(),
    description: createRef<HTMLTextAreaElement>(),
  }));
  const busy = change.isPending;
  // After a failure with errors of fields alone, the first of them takes the
  // focus, or its error is announced when it holds the focus already; the
  // error of the form takes it itself (docs/behaviors.md, Accessibility,
  // Announcements). It moves once for each submission that fails, not as an
  // error goes while the user types.
  const focusPending = useRef(false);
  const { focusField, region } = useFieldErrorFocus(
    failure.title !== undefined || failure.description !== undefined,
  );
  useEffect(() => {
    if (!focusPending.current) {
      return;
    }
    focusPending.current = false;
    if (failure.form !== undefined) {
      return;
    }
    const member = MEMBERS.find((name) => failure[name] !== undefined);
    const error = member === undefined ? undefined : failure[member];
    if (member !== undefined && error !== undefined) {
      focusField(refs[member].current, error);
    }
  }, [failure, refs, focusField]);
  const { close, question } = useDiscardQuestion({
    held: changedFrom(opened, input) && !busy,
    consequence: `The title and the description of ${ticketId} aren't changed.`,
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
    const { fields, unmatched } = validationErrorFields(error, MEMBERS);
    setFailure({
      title: fields.includes("title") ? MESSAGE_INVALID_VALUE : undefined,
      description: fields.includes("description")
        ? MESSAGE_INVALID_VALUE
        : undefined,
      form: unmatched ? presentChangeFailure(error) : undefined,
    });
  };

  const send = async (data: TicketUpdateRequest) => {
    sent.current = changedText(data);
    try {
      await change.mutateAsync({ ticketId, data });
    } catch (failed) {
      if (mounted.current) {
        fail(failed);
      }
    }
  };

  // Enter in Title submits the form also while the change is in progress,
  // since the form has one field that a single line holds
  // (src/components/button.tsx), so Save guards its submission itself.
  const save = () => {
    if (change.isPending) {
      return;
    }
    if (!changedFrom(opened, input)) {
      onClose();
      return;
    }
    const checks = checked(input, cve);
    focusPending.current = true;
    setFailure({ ...checks, form: undefined });
    if (checks.title !== undefined || checks.description !== undefined) {
      return;
    }
    const data = updateBody(ticket, input);
    // A text typed in a field that its checkbox then disabled, on a Ticket
    // without a text of its own, changes nothing that Save sends.
    if (data.title === undefined && data.description === undefined) {
      onClose();
      return;
    }
    void send(data);
  };

  const typeText = (member: TicketTextMember, text: string) => {
    if (failure[member] !== undefined) {
      setFailure((current) => ({ ...current, [member]: undefined }));
    }
    setInput((current) => ({
      ...current,
      [member]: { ...current[member], text },
    }));
  };

  // A checkbox that the user checks takes the error of its field away, and
  // the line that then shows below the field is announced by the form's own
  // status region, since assistive technologies do not read the description
  // of the checkbox again as it changes while it holds the focus
  // (docs/behaviors.md, Accessibility, Announcements).
  const choose = (member: TicketTextMember, useCve: boolean) => {
    if (useCve && failure[member] !== undefined) {
      setFailure((current) => ({ ...current, [member]: undefined }));
    }
    const next = { ...input[member], useCve };
    setInput((current) => ({ ...current, [member]: next }));
    const line = saveLine(member, next, ticket);
    setNotice((current) =>
      line === undefined
        ? undefined
        : { key: (current?.key ?? 0) + 1, text: line },
    );
  };

  const memberFields = (member: TicketTextMember) => {
    const { text, useCve } = input[member];
    const line = saveLine(member, input[member], ticket);
    const lineId = line === undefined ? undefined : lineIds[member];
    const common = {
      label: WORDS[member].label,
      name: member,
      value: text,
      onChange: (value: string) => {
        typeText(member, value);
      },
      isReadOnly: busy,
      isDisabled: useCve,
      error: failure[member],
    };
    let field: ReactNode;
    if (member === "title") {
      field = (
        <TextField
          {...common}
          description={cve === null ? "Required without a CVE." : undefined}
          inputRef={refs.title}
        />
      );
    } else {
      field = (
        <TextAreaField
          {...common}
          optional={cve === null}
          description="What the issue is, who reported it, and where it is discussed."
          inputRef={refs.description}
        />
      );
    }
    return (
      <div className="flex flex-col gap-1">
        {field}
        {line !== undefined && (
          <p id={lineId} className="mt-0.5 text-13 text-fg-muted">
            {line}
          </p>
        )}
        {cve !== null && (
          <CveChoice
            member={member}
            cve={cve}
            isSelected={useCve}
            lineId={lineId}
            isReadOnly={busy}
            onChange={(selected) => {
              choose(member, selected);
            }}
          />
        )}
      </div>
    );
  };

  return (
    <ModalDialog
      isOpen
      onClose={close}
      width="form"
      title={`Edit the title and the description of ${ticketId}`}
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
      {/* Sentinel never changes the text of a Ticket by itself, so a text
          written here stays when a CVE gets its own (Sentinel
          docs/features/tickets/tickets.md, Title and Description, No
          automatic change). */}
      <p className="text-fg-muted">
        {cve === null ? (
          <>
            A title or a description written here takes the place of that of a
            CVE associated with <Unbroken>{ticketId}</Unbroken> later.
          </>
        ) : (
          <>
            A title or a description written here takes the place of that of{" "}
            <Unbroken>{cve.cve_id}</Unbroken> for every user.{" "}
            <Unbroken>{cve.cve_id}</Unbroken> keeps its own.
          </>
        )}
      </p>
      <FirstFieldFocus>
        <Form
          id={formId}
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            save();
          }}
          className="mt-4 flex flex-col gap-3"
        >
          {failure.form !== undefined && (
            <DialogErrorMessage error={failure.form} />
          )}
          {memberFields("title")}
          {memberFields("description")}
          {region}
          <output className="sr-only">
            <span key={notice?.key}>{notice?.text}</span>
          </output>
        </Form>
      </FirstFieldFocus>
    </ModalDialog>
  );
}

// Edit title and description, from the first part of Overview: the state of
// its dialog, which the screen keeps outside the part, so that the
// announcement of its outcome stays. Once Sentinel confirms the change, the
// dialog closes, the focus returns to the pencil, and the outcome is
// announced once the read of the Ticket after it arrives, or shows in the
// message area when that read fails (useOutcomeAfterRead); the outcome of a
// change that ends after the user left the tab shows there too, naming the
// Ticket (docs/behaviors.md, Outcome of a Change). Whatever the outcome, the
// screen then reads again what the change affects: the Ticket, the work of
// a maintainer on it, the users who acted on it, its audit log, and the
// reads of the Ticket list, whose Title column and search the title
// changes; not the duplicates of the Ticket, which a text does not change.
export function useEditText(ticket: TicketDetail) {
  const ticketId = ticket.ticket_id;
  const user = useSignedInUser();
  const record = useMemo(() => ticketRecord(ticketId), [ticketId]);
  const ticketRead = useGetTicket(ticketId, { query: { enabled: false } });
  const outcome = useOutcomeAfterRead(ticketRead, record);
  const [open, setOpen] = useState(false);
  const capable = user?.capabilities.includes("triage_ticket") === true;
  return {
    // Whether the part shows the pencil: to a user who holds triage_ticket,
    // in every status, since Sentinel accepts the change also on an Ignored
    // or Duplicated Ticket (Sentinel docs/features/tickets/tickets.md, Update
    // Ticket), and while the dialog is open, which keeps it as it opened
    // (docs/behaviors.md, The Signed-in User).
    offered: capable || open,
    open: () => {
      setOpen(true);
    },
    dialog: open && (
      <EditTextDialog
        ticket={ticket}
        record={record}
        onClose={() => {
          setOpen(false);
        }}
        onDone={(text) => {
          setOpen(false);
          outcome.after(text);
        }}
      />
    ),
    region: outcome.region,
  };
}

export type EditText = ReturnType<typeof useEditText>;

interface EditTextPencilProps {
  onPress: () => void;
}

// The pencil of the title, at the end of the line of the heading of the part
// (docs/design-system.md, Detail Screens): an icon button of 24 px with
// pencil at 14 px, named "Edit title and description", which its tooltip
// shows. When it leaves the page while it holds the focus, as after a read
// of the signed-in user took triage_ticket away, the focus moves to the
// screen's heading (docs/behaviors.md, Accessibility, Focus after an
// action).
export function EditTextPencil({ onPress }: EditTextPencilProps) {
  return (
    <FocusHandOff>
      <IconButton
        label="Edit title and description"
        icon={Pencil}
        size="inline"
        onPress={onPress}
      />
    </FocusHandOff>
  );
}
