import { ChevronDown, ListFilter, X } from "lucide-react";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import {
  Autocomplete,
  Button as AriaButton,
  CheckboxGroup,
  Dialog,
  DialogTrigger,
  Label,
  ListBox,
  ListBoxSection,
  Popover,
  Select,
  SelectValue,
} from "react-aria-components";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { FOCUS_RING } from "./focus-ring";
import { FirstFieldFocus, focusFirstField } from "./modal-dialog";
import { Option, OPTIONS_POPOVER } from "./options";
import type { Read } from "./read-view";
import {
  userListOf,
  UserListStatus,
  UserSearchField,
  UserSections,
  type Choice,
  type UserSearch,
  type UsersPage,
} from "./user-list";

// The filters of a list (docs/design-system.md, Lists): Filters in the
// toolbar, which opens a popover with a group of checkboxes for each filter
// and ends with Clear filters, which removes the filters, and Clear filters
// in the empty state of a list whose records do not match, which removes the
// search and the filters.

export interface FilterOption<T extends string> {
  // The value that the filter sends.
  value: T;
  // Its label, such as the name of the value, with its mark.
  label: ReactNode;
}

interface FilterGroupProps<T extends string> {
  // The name of the filter, above its checkboxes.
  label: string;
  // Its values, in their order.
  options: readonly FilterOption<T>[];
  // The values that apply.
  selected: readonly T[];
  // Applies the values that the user selects, in the order of the options.
  onChange: (values: T[]) => void;
}

// A filter as a group of checkboxes: its name in text-12, weight 500,
// fg-muted, and below it, 4 px apart, its checkboxes in a row that wraps,
// 16 px apart. A change applies at once.
export function FilterGroup<T extends string>({
  label,
  options,
  selected,
  onChange,
}: FilterGroupProps<T>) {
  return (
    <CheckboxGroup
      value={[...selected]}
      onChange={(values) => {
        onChange(
          options
            .filter((option) => values.includes(option.value))
            .map((option) => option.value),
        );
      }}
      className="flex flex-col gap-1"
    >
      <Label className={FILTER_NAME}>{label}</Label>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {options.map((option) => (
          <Checkbox key={option.value} value={option.value}>
            {option.label}
          </Checkbox>
        ))}
      </div>
    </CheckboxGroup>
  );
}

// The name of a filter, above its field or its checkboxes.
const FILTER_NAME = "text-12 font-medium text-fg-muted";

// The field-like button of a select of a filter.
const SELECT_BUTTON = `flex h-10 items-center justify-between gap-2 rounded-md border border-border-strong bg-surface px-4 text-start text-15 text-fg ${FOCUS_RING}`;

export interface SelectOption<T extends string> {
  // The value that the filter sends.
  value: T;
  // The text of the option, which the keyboard finds it by.
  text: string;
  // Its label, such as a user in the full form.
  label: ReactNode;
  // What the field shows when the option applies, where it differs from the
  // label, such as a user on one line; the label otherwise.
  shown?: ReactNode;
}

// What the field of a select shows for the option that applies, among its
// groups: what the option shows there, or its label.
function shownValue<T extends string>(
  groups: readonly (readonly SelectOption<T>[])[],
  selected: T,
): ReactNode {
  const option = groups.flat().find((item) => item.value === selected);
  return option?.shown ?? option?.label;
}

interface FilterSelectProps<T extends string> {
  // The name of the filter, above its field.
  label: string;
  // Its options, in groups that a line separates, in their order; an empty
  // group shows nothing.
  groups: readonly (readonly SelectOption<T>[])[];
  // In place of the options that the filter reads, while they load or when
  // their read fails: the loading indicator or the message of the failure.
  status?: ReactNode;
  // Whether a status region of the menu announces the status as it changes,
  // which it does unless the page announces the same already, such as the
  // failure of a read that the screen shows in its place
  // (src/components/announcer.tsx), so that it is not announced twice.
  announcesStatus?: boolean;
  // The value that applies.
  selected: T;
  // What the field shows when the value that applies is not among the
  // options, such as a user whom the read of the options does not return.
  unlisted: ReactNode;
  // Applies the value that the user chooses.
  onChange: (value: T) => void;
}

// A filter of one value among a short list that the screen reads, as a
// select (docs/design-system.md, Lists; Forms): its name above it, then a
// field-like button 40 px high that shows the option that applies, as the
// option shows it or on one line (SelectOption), and ends with chevron-down,
// which opens the options below it as a menu, at least as wide as the
// button, each at least 36 px high with check at its end when it applies,
// and the groups separated by border lines. A choice applies at once.
export function FilterSelect<T extends string>({
  label,
  groups,
  status,
  announcesStatus = true,
  selected,
  unlisted,
  onChange,
}: FilterSelectProps<T>) {
  const shown = groups.filter((group) => group.length > 0);
  const statusId = useId();
  const described = <div id={statusId}>{status}</div>;
  return (
    <Select
      value={selected}
      onChange={(key) => {
        const option = shown.flat().find((item) => item.value === key);
        if (option !== undefined) {
          onChange(option.value);
        }
      }}
      className="flex flex-col gap-1"
    >
      <Label className={FILTER_NAME}>{label}</Label>
      <AriaButton className={SELECT_BUTTON}>
        <SelectValue className="flex min-w-0 items-center">
          {({ isPlaceholder }) =>
            isPlaceholder ? unlisted : shownValue(shown, selected)
          }
        </SelectValue>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-fg-muted" />
      </AriaButton>
      <Popover offset={4} className={OPTIONS_POPOVER}>
        {/* The status describes the options, so that it is read as the
            menu opens, also when it was there before. */}
        <ListBox aria-describedby={statusId} className="outline-none">
          {shown.map((group, index) => (
            <ListBoxSection
              // The groups have no other key, and their order is fixed.
              key={index}
              className={index === 0 ? "" : "mt-1 border-t border-border pt-1"}
            >
              {group.map((option) => (
                <Option
                  key={option.value}
                  id={option.value}
                  textValue={option.text}
                >
                  {option.label}
                </Option>
              ))}
            </ListBoxSection>
          ))}
        </ListBox>
        {/* A status region that is there before what it holds, so that
            assistive technologies announce the loading or the failure of the
            options while the menu holds the focus. */}
        {announcesStatus ? (
          <output className="block">{described}</output>
        ) : (
          described
        )}
      </Popover>
    </Select>
  );
}

interface FilterUserSelectProps {
  // The name of the filter, above its field.
  label: string;
  // The accessible name of the search field of its menu, which its
  // placeholder shows.
  searchLabel: string;
  // The values that the menu offers before the users while no term is
  // typed, such as Unassigned, each with a key that cannot be the id of a
  // user, a UUID.
  choices: readonly Choice[];
  // The term of the search field (useUserSearch), and the read of the users
  // of the term, which the caller sends while the menu is open: the first 20
  // by username without a term, and with 1 character, and those that match
  // from 2 characters.
  users: UserSearch;
  read: Read<UsersPage>;
  // A user who shows with a label wherever they are listed, such as the
  // signed-in user with You, or undefined.
  marked: { id: string; label: string } | undefined;
  // The value that applies: the key of a choice or the id of a user.
  selected: string;
  // What the field shows for it, such as the user in the full form.
  value: ReactNode;
  // Whether the menu is open.
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  // Applies the value that the user chooses: the key of a choice or the id
  // of a user.
  onChange: (key: string) => void;
}

// A filter of one user among many, as a select whose menu holds the combobox
// of users that lists its users at once (docs/design-system.md, Lists;
// Forms): its name above it, then a field-like button 40 px high that shows
// the value that applies and ends with chevron-down. It opens below it, at
// least as wide as the button, a menu with 8 px of padding: the search field
// at its top, which takes the focus, then, 8 px below it, the choices while
// no term is typed, apart from the users by a border line, and the users,
// each on two lines with the username and the labels (UserOptionLabel),
// which scroll beneath the field; below them, how many more there are, "No
// users match.", the loading indicator, or the message of the failure of
// their read, which a status region announces. The value that applies shows
// with check. A choice applies at once and closes the menu, and so does the
// value that applies, without a change. Escape empties the field that holds
// a term, then closes the menu, whose field is empty when it opens again.
export function FilterUserSelect({
  label,
  searchLabel,
  choices,
  users,
  read,
  marked,
  selected,
  value,
  isOpen,
  onOpenChange,
  onChange,
}: FilterUserSelectProps) {
  const statusId = useId();
  const list = userListOf(users, read, undefined);
  return (
    <Select
      value={selected}
      onChange={(key) => {
        if (typeof key === "string") {
          onChange(key);
        }
      }}
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          users.setInput("");
        }
        onOpenChange(open);
      }}
      className="flex flex-col gap-1"
    >
      <Label className={FILTER_NAME}>{label}</Label>
      <AriaButton className={SELECT_BUTTON}>
        <SelectValue className="flex min-w-0 items-center">
          {() => value}
        </SelectValue>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-fg-muted" />
      </AriaButton>
      <Popover
        offset={4}
        className="flex max-h-96 max-w-[calc(100vw-1rem)] min-w-(--trigger-width) flex-col rounded-lg border border-border bg-surface p-2 shadow-lg outline-none"
      >
        <Autocomplete
          // The users change once the term has settled, after the input, so
          // the arrow keys make an option current, and Enter chooses only
          // that one (src/components/user-picker.tsx).
          disableAutoFocusFirst
          inputValue={users.input}
          onInputChange={users.setInput}
        >
          {/* The search field takes the focus as the menu opens. */}
          <FirstFieldFocus>
            <UserSearchField label={searchLabel} />
          </FirstFieldFocus>
          <ListBox
            // Named by its users and by the name of the filter, which the
            // select gives it.
            aria-label="Users"
            aria-describedby={statusId}
            className="mt-2 min-h-0 overflow-y-auto outline-none"
          >
            <UserSections
              list={list}
              choices={choices}
              busy={null}
              marked={marked}
            />
          </ListBox>
          <UserListStatus
            id={statusId}
            waiting={list.waiting}
            status={list.status}
          />
        </Autocomplete>
      </Popover>
    </Select>
  );
}

interface FiltersProps {
  // The number of the filters that apply, which follows the label.
  applied: number;
  // Removes the filters of the list, and keeps its search, its view, and its
  // sorting.
  onClear: () => void;
  // The filters, each a FilterGroup, in their order.
  children: ReactNode;
}

// Filters, a secondary button 32 px high with list-filter, followed by the
// number of the filters that apply, which assistive technologies read as
// "2 applied". It ends the toolbar, where no control appears or leaves as the
// user refines the list, so that it and its popover keep their place
// (docs/design-system.md, Lists). It opens below it, aligned to its end, a
// popover named "Filters" with the filters 16 px apart, at most 448 px wide,
// on surface with a border line, an 8 px radius, a shadow, and 16 px of
// padding, whose first checkbox takes the focus, and which ends with Clear
// filters (PopoverClearFilters). Its content scrolls within it when the
// window is shorter, such as at a high zoom. Escape or a click outside closes
// it, and the focus returns to Filters. While it is open, the list announces
// what it shows after a change through the announcer of the page, which the
// popover leaves in reach (src/components/announcer.tsx).
export function Filters({ applied, onClear, children }: FiltersProps) {
  return (
    <DialogTrigger>
      <Button size="small">
        <ListFilter aria-hidden className="size-4" />
        <span>
          Filters
          {applied > 0 && (
            <>
              {" "}
              <span className="text-fg-muted tabular-nums">{applied}</span>
              <span className="sr-only"> applied</span>
            </>
          )}
        </span>
      </Button>
      <Popover
        placement="bottom end"
        offset={4}
        className="w-112 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-border bg-surface p-4 shadow-lg outline-none"
      >
        <Dialog
          aria-label="Filters"
          className="flex flex-col gap-4 outline-none"
        >
          <FirstFieldFocus>{children}</FirstFieldFocus>
          <PopoverClearFilters disabled={applied === 0} onPress={onClear} />
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

interface PopoverClearFiltersProps {
  // Whether no filter applies.
  disabled: boolean;
  // Removes the filters of the list (FiltersProps).
  onPress: () => void;
}

// Clear filters at the end of the popover of Filters: a border line across
// its content, 16 px below the last filter, and 12 px below it, at its end, a
// quiet button 32 px high with x, which scroll with the filters. It is always
// there, so that the popover keeps its height as the first filter applies
// and as the last one goes, and it is disabled while no filter applies. When
// it becomes disabled while it holds the focus, as once it removed the
// filters, the focus moves to the first field of the popover, as it opened,
// rather than to the popover itself (docs/design-system.md, Lists): a
// disabled button takes no focus.
function PopoverClearFilters({ disabled, onPress }: PopoverClearFiltersProps) {
  const ref = useRef<HTMLButtonElement>(null);
  // Whether the button held the focus as it became disabled: Chromium takes
  // the focus from it as soon as it is disabled, before the effect below,
  // so the loss of the focus of a disabled button does not count.
  const focused = useRef(false);
  useLayoutEffect(() => {
    if (disabled) {
      if (focused.current) {
        focusFirstField(ref.current?.closest('[role="dialog"]'));
      }
      focused.current = false;
    }
  }, [disabled]);
  return (
    <div className="flex justify-end border-t border-border pt-3">
      <Button
        ref={ref}
        variant="quiet"
        size="small"
        isDisabled={disabled}
        onPress={onPress}
        onFocusChange={(isFocused) => {
          if (ref.current?.disabled !== true) {
            focused.current = isFocused;
          }
        }}
      >
        <X aria-hidden className="size-4" />
        Clear filters
      </Button>
    </div>
  );
}

interface ClearFiltersProps {
  // Removes the search and the filters of the list, and keeps its view and
  // its sorting.
  onPress: () => void;
}

// What the user refined a list with: filters, with or without the search;
// the search alone; or nothing. It decides the empty state of a page
// without records (docs/behaviors.md, Empty States), and whether it offers
// Clear filters.
export function refinedBy(
  filtersApplied: number,
  search: string | undefined,
): "search" | "filters" | undefined {
  if (filtersApplied > 0) {
    return "filters";
  }
  return search === undefined ? undefined : "search";
}

// Clear filters as the action of the empty state of a list whose records do
// not match its filters or its search: a secondary button with x, which
// removes the search and the filters (docs/behaviors.md, Empty States;
// docs/design-system.md, Lists; Empty States).
export function ClearFiltersAction({ onPress }: ClearFiltersProps) {
  return (
    <Button onPress={onPress}>
      <X aria-hidden className="size-4" />
      Clear filters
    </Button>
  );
}
