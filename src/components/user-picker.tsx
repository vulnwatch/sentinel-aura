import { CircleAlert } from "lucide-react";
import { useEffect, useId, useRef, type Key } from "react";
import { Autocomplete, FieldError, ListBox } from "react-aria-components";
import type { ListUsersAssignmentEligibilityItem } from "../api/generated/model";
import { useListUsers } from "../api/generated/users";
import { useFieldErrorFocus } from "./field-error-focus";
import type { UserFields } from "./user";
import {
  LISTED_USERS,
  userListOf,
  UserListStatus,
  UserSearchField,
  UserSections,
  useUserSearch,
  type NamedUser,
} from "./user-list";

// A combobox of users that lists its users at once (docs/design-system.md,
// Forms), as the control of a field that a pencil opens in a popover, whose
// choice applies at once (docs/design-system.md, Detail Screens), such as the
// assignee picker of a Ticket.

// The key of the action that the picker offers before its users, which
// cannot be the id of a user, a UUID.
const ACTION_KEY = "action";

interface UserPickerProps {
  // The accessible name of the search field, which its placeholder shows.
  label: string;
  // The assignment eligibility of the users that the picker lists (Sentinel
  // docs/features/identity/user-management.md, List Users).
  eligibility: readonly ListUsersAssignmentEligibilityItem[];
  // The user that comes first, such as the signed-in user, with the label
  // that names them, such as You, or undefined.
  first: NamedUser | undefined;
  // The user who holds the field, whom the picker marks as chosen, by id.
  chosen: string | null;
  // The choice whose change is in progress, a user's id or "action", during
  // which the other choices are unavailable.
  busy: string | null;
  // An action that the picker offers before its users while no term is
  // typed, such as Unassign yourself, or undefined.
  action: string | undefined;
  // Applies a choice: a user, or the action.
  onChoose: (choice: UserFields | "action") => void;
  // What the status region says while a choice is in progress.
  busyText: string;
  // The error of the field, or undefined: a new error for each failure.
  error: string | undefined;
  // Tells that the user changed the term, after which the error of the field
  // no longer applies.
  onInput: () => void;
}

// The search field (UserSearchField), then the users below it (userListOf):
// without a term, and with 1 character, the first 20 users of the
// eligibility, by username, the first user at once among them; from 2
// characters, once the user has stopped typing, the first 20 users of the
// eligibility that match the term, the first user when they match. The
// action, without a term, and the first user stand before the others, apart
// by a border line. Each user shows in the full form at the small size with
// the username and the labels, the chosen one with check, and the busy
// choice with loader-circle in its place, the others unavailable meanwhile.
// Below them, how many more there are, or "No users match.", the loading
// indicator or the message of the failure of their read, and that a choice
// is in progress, which a status region announces. The error of the field
// follows the field, after circle-alert, and assistive technologies read it
// with the field; as it shows, the field takes the focus, or the error is
// announced when the field holds the focus already, as it does while the
// user chooses (docs/behaviors.md, Accessibility, Announcements). What the
// picker reads is read once as it opens, and again for each term, and not
// when the tab returns to the foreground (docs/behaviors.md, Loading).
export function UserPicker({
  label,
  eligibility,
  first,
  chosen,
  busy,
  action,
  onChoose,
  busyText,
  error,
  onInput,
}: UserPickerProps) {
  const statusId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const { focusField, region } = useFieldErrorFocus(error !== undefined);
  useEffect(() => {
    if (error !== undefined) {
      focusField(inputRef.current, error);
    }
  }, [error, focusField]);
  const users = useUserSearch();
  const { term, searching } = users.search;
  const read = useListUsers(
    {
      ...(searching ? { search: term } : {}),
      assignment_eligibility: eligibility,
      per_page: LISTED_USERS,
    },
    { query: { gcTime: 0, refetchOnWindowFocus: false } },
  );
  const list = userListOf(users, read, first);
  const choices =
    action === undefined
      ? []
      : [{ id: ACTION_KEY, text: action, label: action }];

  const choose = (key: Key) => {
    if (busy !== null) {
      return;
    }
    if (key === ACTION_KEY) {
      onChoose("action");
      return;
    }
    const user = list.users.find((candidate) => candidate.id === key);
    if (user !== undefined) {
      onChoose(user);
    }
  };

  return (
    <Autocomplete
      // The users change once the term has settled, after the input, so a
      // user that the input made current could leave the list while the
      // field still names it; the arrow keys make one current instead, and
      // Enter chooses only that one.
      disableAutoFocusFirst
      inputValue={users.input}
      onInputChange={(text) => {
        if (text !== users.input) {
          onInput();
        }
        users.setInput(text);
      }}
    >
      <UserSearchField
        label={label}
        isInvalid={error !== undefined}
        inputRef={inputRef}
      >
        {/* The place of the error, which keeps the space below the field
            also without one, with the status region that announces it. */}
        <div>
          <FieldError className="flex gap-1.5 text-13 font-medium text-danger-on-soft">
            <CircleAlert aria-hidden className="mt-0.75 size-3.5 shrink-0" />
            <span>{error}</span>
          </FieldError>
          {region}
        </div>
      </UserSearchField>
      <ListBox
        aria-label="Users"
        aria-describedby={statusId}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={chosen === null ? [] : [chosen]}
        // While a choice is in progress, the others are unavailable
        // (docs/design-system.md, Menus, Popovers, and Tooltips).
        disabledKeys={
          busy === null
            ? undefined
            : [ACTION_KEY, ...list.users.map((user) => user.id)].filter(
                (key) => key !== busy,
              )
        }
        onSelectionChange={(keys) => {
          if (keys !== "all") {
            const [key] = keys;
            if (key !== undefined) {
              choose(key);
            }
          }
        }}
        className="mt-2 max-h-72 overflow-y-auto outline-none"
      >
        <UserSections
          list={list}
          choices={choices}
          busy={busy}
          marked={undefined}
        />
      </ListBox>
      <UserListStatus
        id={statusId}
        waiting={list.waiting}
        status={busy === null ? list.status : busyText}
      />
    </Autocomplete>
  );
}
