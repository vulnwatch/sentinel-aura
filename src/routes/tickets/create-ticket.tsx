import { useQueryClient } from "@tanstack/react-query";
import { linkOptions, useNavigate } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import {
  createRef,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Form } from "react-aria-components";
import {
  cveIdError,
  isRequestFailure,
  MESSAGE_INVALID_VALUE,
  presentChangeFailure,
  presentLeftCreateTicketFailure,
  validationErrorFields,
  type CveIdError,
} from "../../api/errors";
import { getGetCveQueryKey } from "../../api/generated/cves";
import {
  AssignmentEligibility,
  SeverityValue,
  type CurrentUserData,
  type TicketCreateRequest,
} from "../../api/generated/model";
import {
  getListTicketsQueryKey,
  useCreateTicket,
} from "../../api/generated/tickets";
import { Button } from "../../components/button";
import { useMounted } from "../../components/change-outcome";
import { CheckboxField } from "../../components/checkbox";
import { COUNT } from "../../components/count";
import {
  CveIdErrorText,
  cveIdFormatCheck,
  typedCveId,
} from "../../components/cve-id";
import { useDiscardQuestion } from "../../components/discard-question";
import { useFieldErrorFocus } from "../../components/field-error-focus";
import { useShowMessage } from "../../components/message-area";
import {
  DialogErrorMessage,
  FirstFieldFocus,
  ModalDialog,
  type DialogError,
} from "../../components/modal-dialog";
import { characters } from "../../components/search-combobox";
import { SelectField, type FieldOption } from "../../components/select-field";
import { Severity, severityName } from "../../components/severity";
import { TextAreaField, TextField } from "../../components/text-field";

// Create Ticket, Create Ticket, POST /api/v1/tickets, from the Ticket list
// (src/routes/tickets.tsx), for a user who holds create_ticket: a dialog
// with the Ticket's own title and description, its CVE ID, its severity
// without a CVE, and, for a user who holds manage_confidentiality, whether it
// is confidential; once Sentinel creates it, the screen of the new Ticket
// opens (docs/screens/ticket-list.md, Actions; Sentinel
// docs/features/tickets/tickets.md, Manual Creation; Title and Description;
// Create Ticket).

// The longest title and description that Sentinel takes, in characters, as
// the pinned OpenAPI document publishes them (Sentinel
// docs/features/tickets/tickets.md, Title and Description).
const LONGEST_TITLE = 256;
const LONGEST_DESCRIPTION = 4096;

// The message of a Ticket without a title and without a CVE ID, which no one
// could recognize: the form requires one of them, although Sentinel does not.
export const MESSAGE_TITLE_OR_CVE = "Enter a title or a CVE ID.";

// The choice of the severity: a severity, or none, which leaves it
// unresolved.
type SeverityChoice = SeverityValue | "unset";

const UNSET = "unset";

// The severities in the order of the contract, after Not set.
const SEVERITY_OPTIONS: readonly FieldOption<SeverityChoice>[] = [
  { value: UNSET, label: "Not set" },
  ...[
    SeverityValue.critical,
    SeverityValue.high,
    SeverityValue.medium,
    SeverityValue.low,
    SeverityValue.none,
  ].map((value) => ({
    value,
    label: severityName(value),
    content: <Severity severity={value} />,
  })),
];

// The input of the form.
interface CreateInput {
  title: string;
  description: string;
  cve: string;
  severity: SeverityChoice;
  confidential: boolean;
}

const EMPTY_INPUT: CreateInput = {
  title: "",
  description: "",
  cve: "",
  severity: UNSET,
  confidential: false,
};

// A text that the form sends: undefined when it is empty or holds whitespace
// alone, which Sentinel does not take, and otherwise the text as the user
// typed it, which Sentinel stores without trimming it (Sentinel
// docs/features/tickets/tickets.md, Title and Description).
function sentText(value: string): string | undefined {
  return value.trim() === "" ? undefined : value;
}

const FIELDS = ["title", "description", "cve_id"] as const;
type Field = (typeof FIELDS)[number];

// What a submission that failed shows: the error of each field, and the
// error at the top of the form, a new object for each failure, so that each
// shows again.
interface FormFailure {
  title: string | undefined;
  description: string | undefined;
  cve: CveIdError | undefined;
  form: DialogError | undefined;
}

const NO_FAILURE: FormFailure = {
  title: undefined,
  description: undefined,
  cve: undefined,
  form: undefined,
};

// The checks of the input before it is sent, as the pinned OpenAPI document
// publishes its constraints (Sentinel docs/api-spec.md, Published Input
// Constraints), each length counted by code point, as Sentinel counts it
// (docs/behaviors.md, Where Errors Appear); and a title or a CVE ID.
function checked(input: CreateInput): FormFailure {
  const title = sentText(input.title);
  const description = sentText(input.description);
  const cveId = typedCveId(input.cve);
  const cveCheck = cveId === "" ? undefined : cveIdFormatCheck(cveId);
  let titleCheck: string | undefined;
  if (title === undefined && cveId === "") {
    titleCheck = MESSAGE_TITLE_OR_CVE;
  } else if (title !== undefined && characters(title) > LONGEST_TITLE) {
    titleCheck = `Enter at most ${COUNT.format(LONGEST_TITLE)} characters.`;
  }
  return {
    title: titleCheck,
    description:
      description !== undefined && characters(description) > LONGEST_DESCRIPTION
        ? `Enter at most ${COUNT.format(LONGEST_DESCRIPTION)} characters.`
        : undefined,
    cve:
      cveCheck === undefined
        ? undefined
        : { message: cveCheck, holder: undefined },
    form: undefined,
  };
}

function hasFailure(failure: FormFailure): boolean {
  return (
    failure.title !== undefined ||
    failure.description !== undefined ||
    failure.cve !== undefined ||
    failure.form !== undefined
  );
}

// The request body: only what the user entered, the CVE ID in the form that
// the contract writes, the severity only without a CVE ID, since Sentinel
// then derives it from CVSS, and is_confidential only when Confidential is
// checked, since its presence alone requires manage_confidentiality
// (Sentinel docs/features/tickets/tickets.md, Create Ticket). Only a user
// whom the dialog offers Confidential can check it.
function createBody(input: CreateInput): TicketCreateRequest {
  const title = sentText(input.title);
  const description = sentText(input.description);
  const cveId = typedCveId(input.cve);
  return {
    ...(title === undefined ? {} : { title }),
    ...(description === undefined ? {} : { description }),
    ...(cveId === ""
      ? input.severity === UNSET
        ? {}
        : { severity: input.severity }
      : { cve_id: cveId }),
    ...(input.confidential ? { is_confidential: true } : {}),
  };
}

// What the creation does for the user, which the dialog states: Sentinel
// assigns the new Ticket to a creator who can be its assignee, and it
// starts in Analysis; otherwise it starts in New, without an assignee
// (Sentinel docs/features/tickets/tickets.md, Manual Creation). The
// assignment eligibility of the signed-in user admits a confidential Ticket
// when it is all, and every other Ticket when it is all or
// non_confidential; a value that the pinned contract does not list admits
// none (docs/screen-map.md, Roles, Principles).
function outcomeText(user: CurrentUserData, confidential: boolean): string {
  const eligibility = user.assignment_eligibility;
  const assigned =
    eligibility === AssignmentEligibility.all ||
    (!confidential && eligibility === AssignmentEligibility.non_confidential);
  return assigned
    ? "Once created, the Ticket opens, assigned to you, in Analysis."
    : "Once created, the Ticket opens in New, without an assignee.";
}

// Reads again what a creation affects, whatever its outcome: the reads of
// the Ticket list, its counts included, and the CVE that it sent, whose
// Ticket the address of the CVE reads (docs/behaviors.md, Outcome of a
// Change; docs/screen-map.md, Contract URLs).
function useReadAfterCreation() {
  const client = useQueryClient();
  return useCallback(
    (cveId: string) => {
      void client.invalidateQueries({ queryKey: getListTicketsQueryKey() });
      if (cveId !== "") {
        void client.invalidateQueries({ queryKey: getGetCveQueryKey(cveId) });
      }
    },
    [client],
  );
}

interface CreateTicketDialogProps {
  // The signed-in user, whose assignment eligibility the text of the dialog
  // follows.
  user: CurrentUserData;
  onClose: () => void;
}

// The dialog of Create Ticket (docs/design-system.md, Dialogs; Forms), at
// most 560 px wide: what the creation does; then Title, which takes the
// focus as the dialog opens, Description, CVE ID and Severity on one row,
// and Confidential for a user who held manage_confidentiality as the dialog
// opened; then Cancel and Create Ticket, a primary button. Severity is
// disabled while CVE ID holds text, and shows "From the CVE". The form
// checks its input before sending it: a check, a field error of a
// VALIDATION_ERROR, 422 CVE_INVALID_FORMAT, and 409 TICKET_CVE_CONFLICT,
// which names the Ticket that holds the CVE as a link, show at their fields,
// the first of which takes the focus, each until its input changes; every
// other failure shows at the top of the form, which takes the focus, in the
// presentation of a change, as a warning when Sentinel did not confirm it
// (docs/behaviors.md, Where Errors Appear; Retries and Unconfirmed Changes).
// It asks for no confirmation; with input, Cancel, Escape, and every
// navigation of the UI ask "Discard changes?" first. While the creation is
// in progress, the dialog cannot be closed. Once Sentinel creates the
// Ticket, its screen opens, which shows the result; when the user has left
// the Ticket list meanwhile, the message area says so instead, as it shows a
// failure (docs/behaviors.md, Outcome of a Change).
export function CreateTicketDialog({ user, onClose }: CreateTicketDialogProps) {
  const navigate = useNavigate();
  const mounted = useMounted();
  const showMessage = useShowMessage();
  const readAgain = useReadAfterCreation();
  // The CVE ID that the creation in progress sends, which its failure names
  // after the user left the Ticket list.
  const sent = useRef("");
  const create = useCreateTicket({
    mutation: {
      gcTime: 0,
      onSuccess: ({ data }) => {
        if (!mounted.current) {
          showMessage({
            tone: "success",
            text: "Ticket created.",
            record: {
              name: data.ticket_id,
              href: linkOptions({
                to: "/tickets/$ticketId",
                params: { ticketId: data.ticket_id },
              }),
            },
          });
        }
      },
      onError: (failure) => {
        if (mounted.current || !isRequestFailure(failure)) {
          return;
        }
        const presentation = presentLeftCreateTicketFailure(
          failure,
          sent.current,
        );
        if (presentation !== undefined) {
          showMessage({
            tone: presentation.unconfirmed ? "warning" : "danger",
            text: `Create Ticket: ${presentation.message}`,
            reference: presentation.reference,
          });
        }
      },
      onSettled: () => {
        readAgain(sent.current);
      },
    },
  });
  // Confidential shows to a user who holds manage_confidentiality as the
  // dialog opens, and stays while it is open, so that a later read of the
  // signed-in user never removes the choice of a confidential Ticket from a
  // request that the user then sends (docs/behaviors.md, The Signed-in
  // User): Sentinel refuses it if the capability is gone.
  const [offersConfidential] = useState(() =>
    user.capabilities.includes("manage_confidentiality"),
  );
  const formId = useId();
  const [input, setInput] = useState<CreateInput>(EMPTY_INPUT);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<FormFailure>(NO_FAILURE);
  // Whether a creation that Sentinel did not confirm may have created the
  // Ticket, since the dialog opened, whatever the attempts after it.
  const [mayExist, setMayExist] = useState(false);
  // A failure of the UI itself, which the router shows (src/router.ts).
  const [uiFailure, setUiFailure] = useState<{ error: unknown }>();
  const [refs] = useState(() => ({
    title: createRef<HTMLInputElement>(),
    description: createRef<HTMLTextAreaElement>(),
    cve_id: createRef<HTMLInputElement>(),
  }));
  // After a failure with errors of fields alone, the first of them takes the
  // focus, or its error is announced when it holds the focus already; the
  // error of the form takes it itself (docs/behaviors.md, Accessibility,
  // Announcements). It moves once for each submission that fails, not as an
  // error goes while the user types, which would move the input to another
  // field (WCAG 2.2, 3.2.2 On Input).
  const focusPending = useRef(false);
  const { focusField, region } = useFieldErrorFocus(
    failure.title !== undefined ||
      failure.description !== undefined ||
      failure.cve !== undefined,
  );
  useEffect(() => {
    if (!focusPending.current) {
      return;
    }
    focusPending.current = false;
    if (failure.form !== undefined) {
      return;
    }
    const errors: Record<Field, string | undefined> = {
      title: failure.title,
      description: failure.description,
      cve_id: failure.cve?.message,
    };
    const field = FIELDS.find((name) => errors[name] !== undefined);
    const error = field === undefined ? undefined : errors[field];
    if (field !== undefined && error !== undefined) {
      focusField(refs[field].current, error);
    }
  }, [failure, refs, focusField]);
  const entered =
    input.title.trim() !== "" ||
    input.description.trim() !== "" ||
    input.cve.trim() !== "" ||
    input.severity !== UNSET ||
    input.confidential;
  const { close, question } = useDiscardQuestion({
    held: entered && !busy,
    // After a creation that Sentinel did not confirm, the Ticket may exist,
    // which the Ticket list then shows, as it reads its Tickets again.
    consequence: mayExist
      ? "Sentinel may have created the Ticket that you entered: the All view of the Ticket list shows it if it did."
      : "The Ticket that you entered isn't created.",
    onDiscard: onClose,
  });
  if (uiFailure !== undefined) {
    throw uiFailure.error;
  }

  const fail = (error: unknown, cveId: string) => {
    if (!isRequestFailure(error)) {
      setUiFailure({ error });
      return;
    }
    focusPending.current = true;
    const atCve = cveId === "" ? undefined : cveIdError(error, cveId);
    if (atCve !== undefined) {
      setFailure({ ...NO_FAILURE, cve: atCve });
      return;
    }
    const { fields, unmatched } = validationErrorFields(error, FIELDS);
    const presentation = unmatched ? presentChangeFailure(error) : undefined;
    if (presentation?.unconfirmed === true) {
      setMayExist(true);
    }
    setFailure({
      title: fields.includes("title") ? MESSAGE_INVALID_VALUE : undefined,
      description: fields.includes("description")
        ? MESSAGE_INVALID_VALUE
        : undefined,
      cve: fields.includes("cve_id")
        ? { message: MESSAGE_INVALID_VALUE, holder: undefined }
        : undefined,
      form: presentation,
    });
  };

  // While the creation is in progress, the submit button submits nothing
  // (src/components/button.tsx), and neither does Enter in a field, since the
  // form has more than one.
  const submit = async () => {
    const checks = checked(input);
    focusPending.current = true;
    setFailure(checks);
    if (hasFailure(checks)) {
      return;
    }
    const data = createBody(input);
    sent.current = data.cve_id ?? "";
    setBusy(true);
    let created: string;
    try {
      created = (await create.mutateAsync({ data })).data.ticket_id;
    } catch (error) {
      if (mounted.current) {
        fail(error, sent.current);
        setBusy(false);
      }
      return;
    }
    // The dialog stays busy, so that it holds no input, as the screen of the
    // new Ticket opens in its place.
    if (mounted.current) {
      void navigate({
        to: "/tickets/$ticketId",
        params: { ticketId: created },
      });
    }
  };

  const change = <K extends keyof CreateInput>(
    field: K,
    value: CreateInput[K],
  ) => {
    setInput((current) => ({ ...current, [field]: value }));
  };
  const withCve = input.cve.trim() !== "";

  return (
    <ModalDialog
      isOpen
      onClose={close}
      width="form"
      title="Create Ticket"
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
            Create Ticket
          </Button>
          {question}
        </>
      }
    >
      <p className="text-fg-muted">{outcomeText(user, input.confidential)}</p>
      <FirstFieldFocus>
        <Form
          id={formId}
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            void submit();
          }}
          className="mt-4 flex flex-col gap-3"
        >
          {failure.form !== undefined && (
            <DialogErrorMessage error={failure.form} />
          )}
          <TextField
            label="Title"
            name="title"
            description="Required without a CVE ID. It takes the place of the title of the CVE."
            value={input.title}
            onChange={(value) => {
              if (failure.title !== undefined) {
                setFailure((current) => ({ ...current, title: undefined }));
              }
              change("title", value);
            }}
            isReadOnly={busy}
            inputRef={refs.title}
            error={failure.title}
          />
          <TextAreaField
            label="Description"
            optional
            name="description"
            description="What the issue is, who reported it, and where it is discussed. It takes the place of the description of the CVE."
            value={input.description}
            onChange={(value) => {
              if (failure.description !== undefined) {
                setFailure((current) => ({
                  ...current,
                  description: undefined,
                }));
              }
              change("description", value);
            }}
            isReadOnly={busy}
            inputRef={refs.description}
            error={failure.description}
          />
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 grow basis-50">
              <TextField
                label="CVE ID"
                optional
                name="cve_id"
                value={input.cve}
                onChange={(value) => {
                  // A CVE ID also answers the error that asks for a title or
                  // a CVE ID.
                  if (
                    failure.cve !== undefined ||
                    failure.title === MESSAGE_TITLE_OR_CVE
                  ) {
                    setFailure((current) => ({
                      ...current,
                      cve: undefined,
                      title:
                        current.title === MESSAGE_TITLE_OR_CVE
                          ? undefined
                          : current.title,
                    }));
                  }
                  change("cve", value);
                }}
                isReadOnly={busy}
                inputRef={refs.cve_id}
                error={
                  failure.cve === undefined ? undefined : (
                    <CveIdErrorText error={failure.cve} />
                  )
                }
              />
            </div>
            <div className="min-w-0 grow basis-50">
              <SelectField
                label="Severity"
                optional
                name="severity"
                options={SEVERITY_OPTIONS}
                value={input.severity}
                onChange={(value) => {
                  // The choice stays while the creation is in progress, as
                  // the other fields are read-only then.
                  if (!busy) {
                    change("severity", value);
                  }
                }}
                disabledValue={withCve ? "From the CVE" : undefined}
              />
            </div>
          </div>
          {offersConfidential && (
            <CheckboxField
              description="Only the users who see every Ticket, those you grant access to, and the maintainers of its packages see it. For a vulnerability under embargo."
              isSelected={input.confidential}
              onChange={(value) => {
                change("confidential", value);
              }}
              isReadOnly={busy}
            >
              Confidential
              <Lock aria-hidden className="size-3.5 shrink-0 text-fg-muted" />
            </CheckboxField>
          )}
          {region}
        </Form>
      </FirstFieldFocus>
    </ModalDialog>
  );
}
