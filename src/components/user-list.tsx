import { Search, X } from "lucide-react";
import { useState, type ReactNode, type Ref } from "react";
import {
  Button as AriaButton,
  Input,
  ListBoxSection,
  SearchField,
} from "react-aria-components";
import { SEARCH_MAX_LENGTH } from "../search-params";
import { COUNT } from "./count";
import { FOCUS_RING } from "./focus-ring";
import { Label as UserLabel } from "./label";
import { Loading } from "./loading";
import {
  Option,
  OptionsStatus,
  userOptionText,
  UserOptionLabel,
} from "./options";
import { placeMessage, type Read } from "./read-view";
import {
  characters,
  SEARCH_MIN_LENGTH,
  useSearchTerm,
  type SearchTerm,
} from "./search-combobox";
import { Tooltip } from "./tooltip";
import type { UserFields } from "./user";

// The list of a combobox of users that lists its users at once
// (docs/design-system.md, Forms), which the assignee picker of a Ticket and a
// filter of one user among many share (src/components/user-picker.tsx;
// FilterUserSelect, src/components/filters.tsx): the users without a term, or those that
// match a term, the choices that come before them, and what shows below
// them.

// The most users that the list shows, the first by username; a term finds
// the others.
export const LISTED_USERS = 20;

// A page of the users that the list reads, as List Users or List Ticket
// Assignees returns it.
export interface UsersPage {
  data: readonly UserFields[];
  meta: { total: number };
}

// A user who shows with a label that names them, such as the signed-in user
// with You.
export interface NamedUser {
  user: UserFields;
  label: string;
}

// A choice that the list offers before its users while no term is typed,
// such as Unassign yourself or Unassigned: its key, which cannot be the id of
// a user, a UUID, its text, which the keyboard finds it by, and its label.
export interface Choice {
  id: string;
  text: string;
  label: ReactNode;
}

// The text that the user types in the field of the list, and its term
// (useSearchTerm), which the caller holds with the read of the users of the
// term: the first LISTED_USERS without a term, and with 1 character, and
// those that match a term of at least 2 characters.
export interface UserSearch {
  input: string;
  setInput: (text: string) => void;
  search: SearchTerm;
}

export function useUserSearch(): UserSearch {
  const [input, setInput] = useState("");
  return { input, setInput, search: useSearchTerm(input) };
}

// What the list shows.
export interface UserList {
  // Whether no term is typed, while which its choices show.
  untyped: boolean;
  // The user that comes first, when they show.
  first: NamedUser | undefined;
  // The other users, in their order.
  others: readonly UserFields[];
  // Every user that shows, the first included.
  users: readonly UserFields[];
  // What shows below the users: how many more there are, that none match,
  // or the message of the failure of their read; or null.
  status: string | null;
  // Whether the users wait for their read, or for the term to settle, which
  // shows the loading indicator.
  waiting: boolean;
}

// The list of the users of a term (UserSearch) and of their read. Without a
// term, and with 1 character, they are the first users, the first user at
// once among them, as the caller holds them; from 2 characters, once the
// user has stopped typing, the users that match the term, the first user
// when they match.
export function userListOf(
  { search: { typed, term, searching } }: UserSearch,
  read: Read<UsersPage>,
  first: NamedUser | undefined,
): UserList {
  // A term of 1 character keeps the users without a term; a longer one waits
  // for its own.
  const settling = characters(typed) >= SEARCH_MIN_LENGTH && term !== typed;
  const found = settling ? [] : (read.data?.data ?? []);
  const others = found.filter((user) => user.id !== first?.user.id);
  // The first user shows at once without a term, and with a term once the
  // users that match hold them.
  const firstShown =
    first !== undefined &&
    !settling &&
    (!searching || others.length < found.length);
  const shownOthers = searching
    ? others
    : others.slice(0, LISTED_USERS - (firstShown ? 1 : 0));
  const users = firstShown ? [first.user, ...shownOthers] : shownOthers;

  let status: string | null = null;
  const total = read.data?.meta.total ?? 0;
  if (!settling && read.status === "error") {
    status = placeMessage(read);
  } else if (!settling && read.status === "success") {
    if (users.length === 0) {
      status = "No users match.";
    } else if (total > users.length) {
      status = searching
        ? `The first ${COUNT.format(users.length)} of ${COUNT.format(total)} users that match. Type more to narrow them.`
        : `The first ${COUNT.format(users.length)} of ${COUNT.format(total)} users. Type to find the others.`;
    }
  }
  return {
    untyped: typed === "",
    first: firstShown ? first : undefined,
    others: shownOthers,
    users,
    status,
    waiting: settling || read.status === "pending",
  };
}

interface UserOptionProps {
  user: UserFields;
  // Whether the change that choosing the user started is in progress.
  isBusy: boolean;
  // The label that names the user, such as You.
  label: string | undefined;
}

// A user as an option: the full form at the small size with the username and
// the labels.
function UserOption({ user, isBusy, label }: UserOptionProps) {
  return (
    <Option id={user.id} textValue={userOptionText(user)} isBusy={isBusy}>
      <UserOptionLabel
        user={user}
        labels={
          label === undefined ? undefined : <UserLabel>{label}</UserLabel>
        }
      />
    </Option>
  );
}

interface UserSectionsProps {
  list: UserList;
  // The choices before the users, which show while no term is typed.
  choices: readonly Choice[];
  // The choice whose change is in progress, a key, or null.
  busy: string | null;
  // A user who shows with a label wherever they are listed, such as the
  // signed-in user with You, or undefined.
  marked: { id: string; label: string } | undefined;
}

// The options of the list, as the sections of its list box: the choices,
// while no term is typed, and the first user, apart from the other users by
// a border line, as a group of options; then the other users.
export function UserSections({
  list,
  choices,
  busy,
  marked,
}: UserSectionsProps) {
  const shownChoices = list.untyped ? choices : [];
  const labelOf = (user: UserFields) =>
    user.id === marked?.id ? marked.label : undefined;
  return (
    <>
      {(shownChoices.length > 0 || list.first !== undefined) && (
        <ListBoxSection
          className={
            list.others.length > 0 ? "mb-1 border-b border-border pb-1" : ""
          }
        >
          {shownChoices.map((choice) => (
            <Option
              key={choice.id}
              id={choice.id}
              textValue={choice.text}
              isBusy={busy === choice.id}
            >
              {choice.label}
            </Option>
          ))}
          {list.first !== undefined && (
            <UserOption
              user={list.first.user}
              isBusy={busy === list.first.user.id}
              label={list.first.label}
            />
          )}
        </ListBoxSection>
      )}
      <ListBoxSection>
        {list.others.map((user) => (
          <UserOption
            key={user.id}
            user={user}
            isBusy={busy === user.id}
            label={labelOf(user)}
          />
        ))}
      </ListBoxSection>
    </>
  );
}

interface UserSearchFieldProps {
  // The accessible name of the field, which its placeholder shows.
  label: string;
  // Whether the field is invalid, which a 2 px boundary in danger-icon shows.
  isInvalid?: boolean;
  // The input element.
  inputRef?: Ref<HTMLInputElement>;
  // What follows the field, such as the place of its error.
  children?: ReactNode;
}

// The search field of the list, 40 px high, on surface with a border-strong
// boundary and a 6 px radius, starting with search at 16 px in fg-muted and,
// with a term, ending with its clear button, Clear search, which takes at
// most the 500 characters of a query parameter.
export function UserSearchField({
  label,
  isInvalid = false,
  inputRef,
  children,
}: UserSearchFieldProps) {
  return (
    <SearchField
      aria-label={label}
      isInvalid={isInvalid}
      className="group relative flex flex-col gap-1.5"
    >
      <div className="relative flex items-center">
        <Search
          aria-hidden
          className="pointer-events-none absolute start-3 size-4 text-fg-muted"
        />
        <Input
          ref={inputRef}
          placeholder={label}
          maxLength={SEARCH_MAX_LENGTH}
          className={`h-10 w-full rounded-md border border-border-strong bg-surface ps-9 pe-9 text-15 text-fg placeholder:text-fg-muted data-invalid:border-2 data-invalid:border-danger-icon [&::-webkit-search-cancel-button]:hidden ${FOCUS_RING}`}
        />
        <Tooltip text="Clear search" placement="top">
          <AriaButton
            className={`absolute end-2 inline-flex size-6 items-center justify-center rounded-md group-data-empty:hidden data-hovered:bg-surface-hover ${FOCUS_RING}`}
          >
            <X aria-hidden className="size-4" />
          </AriaButton>
        </Tooltip>
      </div>
      {children}
    </SearchField>
  );
}

interface UserListStatusProps {
  // The id of the element that describes the list box.
  id: string;
  // Whether the users wait (UserList), which shows the loading indicator.
  waiting: boolean;
  // What shows below the users (UserList), or null.
  status: string | null;
}

// What shows below the users, in a status region that is there before what
// it holds, so that assistive technologies announce it while the field
// holds the focus.
export function UserListStatus({ id, waiting, status }: UserListStatusProps) {
  return (
    <output className="block">
      <div id={id}>
        {waiting && (
          <OptionsStatus>
            <Loading inValue />
          </OptionsStatus>
        )}
        {status !== null && <OptionsStatus>{status}</OptionsStatus>}
      </div>
    </output>
  );
}
