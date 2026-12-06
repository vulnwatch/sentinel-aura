import { useId, useState, type FormEvent } from "react";
import { Form } from "react-aria-components";
import { isRequestFailure, presentEditRolesFailure } from "../../api/errors";
import {
  RoleValue,
  type UserData,
  type UserDirectoryData,
  type UserRolesUpdateRequest,
} from "../../api/generated/model";
import {
  useGetUserAdmin,
  useSetUserRolesAdmin,
} from "../../api/generated/users";
import { Button } from "../../components/button";
import { useChangeOutcome, useMounted } from "../../components/change-outcome";
import { CheckboxField } from "../../components/checkbox";
import { useDiscardQuestion } from "../../components/discard-question";
import type { MessageRecord } from "../../components/message-area";
import {
  ConfirmationDialog,
  DialogErrorMessage,
  FirstFieldFocus,
  ModalDialog,
  type DialogError,
} from "../../components/modal-dialog";
import { PartRead } from "../../components/read-view";
import { displayName, roleName } from "../../components/user";
import { MANUAL_ORIGIN, useReadAfterUserChange } from "./shared";

// The dialog of Edit roles, from Actions of the page of a user
// (src/routes/user/actions.tsx): the manual roles of the user, Set User
// Roles, POST /api/v1/admin/users/{user}/roles (Sentinel
// docs/features/identity/user-management.md, Set User Roles; Sentinel
// docs/features/identity/rbac.md, Role Origins and Coexistence).

// The roles that the pinned contract lists, in the order in which Sentinel
// returns them, by their values (Sentinel docs/features/identity/rbac.md,
// Role Wire Format).
export const ROLES: readonly RoleValue[] = Object.values(RoleValue).toSorted();

// What each role gives its user, in the words of the UI (Sentinel
// docs/features/identity/rbac.md, Predefined Roles; Business Rule 10).
const ROLE_MEANINGS: Record<RoleValue, string> = {
  admin:
    "Manages users, settings, and fetchers, sets any track to Fixed, and sees every Ticket, confidential included. Other Ticket work needs an analyst role.",
  restricted_analyst:
    "Works on the Tickets that aren't confidential. A person who holds it can be their assignee.",
  vulnerability_analyst:
    "Works on every Ticket and manages confidentiality. A person who holds it can be the assignee of every Ticket.",
};

// The roles that the user holds from an administrator, the manual origin,
// the only one that Set User Roles changes. The dialog says nothing of the
// other origins, the groups of the external identity provider, which only
// external provisioning grants (Sentinel
// docs/features/identity/identity-provisioning.md, Status), and which
// Profile shows.
export function manualRoles(profile: UserData): ReadonlySet<string> {
  return new Set(
    profile.roles
      .filter(({ group_name: group }) => group === MANUAL_ORIGIN)
      .map(({ role }) => role),
  );
}

// The choices of the user: the roles whose checkbox they changed, each with
// whether it is checked. A role that they did not change shows whether the
// user holds it from an administrator, as the latest read of the profile
// says, so the form keeps no copy of the profile (docs/conventions.md, Data
// Read from the API).
export type Choices = ReadonlyMap<RoleValue, boolean>;

// Whether the checkbox of a role is checked.
export function isChecked(
  role: RoleValue,
  manual: ReadonlySet<string>,
  choices: Choices,
): boolean {
  return choices.get(role) ?? manual.has(role);
}

// The request body: the roles checked that the user does not hold from an
// administrator, and those unchecked that they do, in the order of ROLES. A
// role that the pinned contract does not list is never sent. A choice that a
// later read of the profile already shows, such as a role that another
// administrator added meanwhile, sends nothing.
export function rolesBody(
  manual: ReadonlySet<string>,
  choices: Choices,
): Required<UserRolesUpdateRequest> {
  return {
    add: ROLES.filter(
      (role) => choices.get(role) === true && !manual.has(role),
    ),
    remove: ROLES.filter(
      (role) => choices.get(role) === false && manual.has(role),
    ),
  };
}

// Role names in words, such as "Admin and Vulnerability analyst".
const ROLE_LIST = new Intl.ListFormat("en-US", { type: "conjunction" });

function rolesInWords(roles: readonly RoleValue[]): string {
  return ROLE_LIST.format(roles.map(roleName));
}

// The confirmation of a Save that removes roles (docs/behaviors.md,
// Confirmation): its title, its consequence, which names the roles that the
// same Save adds, and its action. Sentinel unassigns the user from the
// Tickets in New, Analysis, and Analyzed of which they can no longer be the
// assignee (Sentinel docs/features/identity/rbac.md, Business Rule 10).
export function removalConfirmation(
  name: string,
  { add, remove: removed }: Required<UserRolesUpdateRequest>,
) {
  const one = removed.length === 1;
  const title = one
    ? `Remove the role ${roleName(removed[0] ?? "")} from ${name}?`
    : `Remove ${removed.length} roles from ${name}?`;
  const gained = add.length === 0 ? "" : ` ${name} gains ${rolesInWords(add)}.`;
  return {
    title,
    consequence: `${name} loses what ${one ? "the role gives" : "the roles give"} at once, and Sentinel unassigns ${name} from the Tickets in New, Analysis, and Analyzed that they can no longer be the assignee of.${gained}`,
    action: one ? "Remove role" : "Remove roles",
  };
}

// The text of the outcome of a change.
export const ROLES_CHANGED = "Roles changed.";

interface RolesFormProps {
  // The complete profile of the user, as its latest read gives it.
  profile: UserData;
  formId: string;
  choices: Choices;
  onChange: (role: RoleValue, selected: boolean) => void;
  busy: boolean;
  error: DialogError | undefined;
  onSubmit: () => void;
}

// The form: an error at its top, then the group Roles, a checkbox for each
// role that the pinned contract lists, each with what the role gives, as a
// group of radio buttons shows its options (docs/design-system.md, Forms).
// The first checkbox takes the focus as it shows.
function RolesForm({
  profile,
  formId,
  choices,
  onChange,
  busy,
  error,
  onSubmit,
}: RolesFormProps) {
  const manual = manualRoles(profile);
  return (
    <FirstFieldFocus>
      <Form
        id={formId}
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          onSubmit();
        }}
        className="flex flex-col gap-3"
      >
        {error !== undefined && <DialogErrorMessage error={error} />}
        <fieldset className="flex min-w-0 flex-col">
          <legend className="text-15 font-medium">Roles</legend>
          <div className="mt-1.5 flex flex-col gap-3">
            {ROLES.map((role) => (
              <CheckboxField
                key={role}
                description={ROLE_MEANINGS[role]}
                isSelected={isChecked(role, manual, choices)}
                onChange={(selected) => {
                  onChange(role, selected);
                }}
                isReadOnly={busy}
              >
                {roleName(role)}
              </CheckboxField>
            ))}
          </div>
        </fieldset>
      </Form>
    </FirstFieldFocus>
  );
}

interface RemovalConfirmationProps {
  isOpen: boolean;
  name: string;
  // The change that Save found, which removes at least one role.
  change: Required<UserRolesUpdateRequest>;
  onCancel: () => void;
  onConfirm: () => void;
}

// The confirmation of a Save that removes roles (removalConfirmation), with
// Cancel, which takes the focus, and Remove role, or Remove roles, a danger
// button.
function RemovalConfirmation({
  isOpen,
  name,
  change,
  onCancel,
  onConfirm,
}: RemovalConfirmationProps) {
  const { title, consequence, action } = removalConfirmation(name, change);
  return (
    <ConfirmationDialog
      isOpen={isOpen}
      onCancel={onCancel}
      title={title}
      action={action}
      onConfirm={onConfirm}
      isBusy={false}
      error={undefined}
    >
      {consequence}
    </ConfirmationDialog>
  );
}

interface EditRolesDialogProps {
  // The user as the page shows them as the dialog opens.
  user: UserDirectoryData;
  record: MessageRecord;
  onClose: () => void;
  // Tells that Sentinel confirmed the change, while the dialog is on the
  // page, before the reads after it are sent (useChangeOutcome).
  onDone: (text: string) => void;
}

// The dialog of Edit roles (docs/design-system.md, Dialogs; Forms), whose
// content is a form alone, titled such as "Edit the roles of Alice Smith".
// It reads the complete profile of the user, Get User (Admin), as it opens,
// which tells the origin of each role, and shows the loading indicator
// until it arrives, or its failure in its place; Profile shares the read
// (src/routes/user-profile.tsx). It then shows a checkbox for each role,
// checked for a role that the user holds from an administrator, the only
// origin that Set User Roles changes, as the latest read says, until the
// user changes it, with what the role gives as its meaning; then Cancel and
// Save, a primary button. Save closes the dialog without a request when the
// checkboxes show what the latest read says; when it removes a role, it first asks for
// confirmation, which says what the user loses and gains and that Sentinel
// unassigns their Tickets of which they can no longer be the assignee
// (docs/behaviors.md,
// Confirmation; Sentinel docs/features/identity/rbac.md, Business Rule 10).
// Sentinel decides whether the signed-in administrator can remove their own
// Admin role: its refusal shows at the top of the form, as every other
// failure does, as a warning when Sentinel did not confirm the change
// (docs/behaviors.md, Where Errors Appear). With changed checkboxes,
// Cancel, Escape, and every navigation of the UI ask "Discard changes?"
// first. While the change is in progress, the dialog cannot be closed and
// the checkboxes are read-only.
export function EditRolesDialog({
  user: shown,
  record,
  onClose,
  onDone,
}: EditRolesDialogProps) {
  const [user] = useState(() => shown);
  const name = displayName(user);
  const read = useGetUserAdmin(user.id);
  const profile = read.data?.data;
  const manual = profile === undefined ? undefined : manualRoles(profile);
  const [choices, setChoices] = useState<Choices>(new Map());
  const readAfter = useReadAfterUserChange();
  const change = useSetUserRolesAdmin({
    mutation: useChangeOutcome(
      record,
      () => ROLES_CHANGED,
      readAfter,
      () => {
        onDone(ROLES_CHANGED);
      },
      presentEditRolesFailure,
    ),
  });
  const mounted = useMounted();
  const formId = useId();
  const [error, setError] = useState<DialogError>();
  // The change that the confirmation asks for, as Save found it, which
  // Remove role sends: a later read of the profile does not change what the
  // user confirms.
  const [confirming, setConfirming] =
    useState<Required<UserRolesUpdateRequest>>();
  // Whether the confirmation is open. It stays on the page once it has
  // opened, so that React Aria returns the focus as it closes, before the
  // dialog itself closes once Sentinel confirms the change.
  const [confirmOpen, setConfirmOpen] = useState(false);
  // A failure of the UI itself, which the router shows (src/router.ts).
  const [uiFailure, setUiFailure] = useState<{ error: unknown }>();
  const busy = change.isPending;
  const body = manual === undefined ? undefined : rolesBody(manual, choices);
  const changed =
    body !== undefined && body.add.length + body.remove.length > 0;
  const { close, question } = useDiscardQuestion({
    held: changed && !busy,
    consequence: `The roles of ${name} aren't changed.`,
    onDiscard: onClose,
  });
  if (uiFailure !== undefined) {
    throw uiFailure.error;
  }

  const send = async (data: Required<UserRolesUpdateRequest>) => {
    setError(undefined);
    try {
      await change.mutateAsync({ user: user.id, data });
    } catch (failed) {
      if (!mounted.current) {
        return;
      }
      if (!isRequestFailure(failed)) {
        setUiFailure({ error: failed });
        return;
      }
      const presentation = presentEditRolesFailure(failed);
      if (presentation !== undefined) {
        setError({ ...presentation });
      }
    }
  };

  // Save, which a busy submit button does not start
  // (src/components/button.tsx), nor before the profile arrives, which the
  // form waits for.
  const save = () => {
    if (body === undefined) {
      return;
    }
    if (!changed) {
      onClose();
      return;
    }
    if (body.remove.length > 0) {
      setConfirming(body);
      setConfirmOpen(true);
      return;
    }
    void send(body);
  };

  return (
    <ModalDialog
      isOpen
      onClose={close}
      width="form-only"
      title={`Edit the roles of ${name}`}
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
            isDisabled={profile === undefined}
          >
            Save
          </Button>
          {question}
          {confirming !== undefined && (
            <RemovalConfirmation
              isOpen={confirmOpen}
              name={name}
              change={confirming}
              onCancel={() => {
                setConfirmOpen(false);
              }}
              onConfirm={() => {
                setConfirmOpen(false);
                void send(confirming);
              }}
            />
          )}
        </>
      }
    >
      {profile === undefined ? (
        <PartRead read={read}>{() => null}</PartRead>
      ) : (
        <RolesForm
          profile={profile}
          formId={formId}
          choices={choices}
          onChange={(role, selected) => {
            setChoices((current) => new Map(current).set(role, selected));
          }}
          busy={busy}
          error={error}
          onSubmit={save}
        />
      )}
    </ModalDialog>
  );
}
