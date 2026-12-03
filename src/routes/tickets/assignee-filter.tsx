import { useState, type ReactNode } from "react";
import { useListTicketAssignees } from "../../api/generated/tickets";
import { useGetUser } from "../../api/generated/users";
import { FilterUserSelect } from "../../components/filters";
import { Label } from "../../components/label";
import { Loading } from "../../components/loading";
import { UserOptionLabel } from "../../components/options";
import {
  LISTED_USERS,
  useUserSearch,
  type Choice,
} from "../../components/user-list";
import { useSignedInUser } from "../../session-gate";
import { UNASSIGNED } from "./shared";

// The assignee filter of the Ticket list (docs/screens/ticket-list.md,
// Content), in the popover of Filters (src/routes/tickets/filters.tsx).

// The value of the filter without an assignee filter, which cannot be the id
// of a user, a UUID.
const ANY_ASSIGNEE = "any";

// The values before the users: Any assignee, which removes the filter, and
// Unassigned, the Tickets without an assignee, in every status.
const CHOICES: readonly Choice[] = [
  { id: ANY_ASSIGNEE, text: "Any assignee", label: "Any assignee" },
  { id: UNASSIGNED, text: "Unassigned", label: "Unassigned" },
];

interface AssigneeFilterProps {
  // The assignee filter that applies: the id of a user, none, or undefined.
  selected: string | undefined;
  // Applies the assignee filter that the user chooses, or removes it.
  onChange: (assignee: string | undefined) => void;
}

// Assignee: Any assignee, Unassigned, then the users who are the assignee of
// a Ticket that the user can see, from List Ticket Assignees, read as its
// menu opens and for each term, and not when the tab returns to the
// foreground (Sentinel docs/features/tickets/tickets.md, List Ticket
// Assignees; docs/behaviors.md, Loading). The signed-in user shows with the
// label You. The field shows the user that the filter names from Get User,
// since the users that the menu lists need not hold them, such as after a
// reload: the loading indicator while it loads, and "Unknown user" in
// fg-muted when it fails; the list applies the filter meanwhile (Sentinel
// docs/features/identity/user-management.md, Get User).
export function AssigneeFilter({ selected, onChange }: AssigneeFilterProps) {
  const me = useSignedInUser();
  const [isOpen, setOpen] = useState(false);
  const users = useUserSearch();
  const { term, searching } = users.search;
  const read = useListTicketAssignees(
    { ...(searching ? { search: term } : {}), per_page: LISTED_USERS },
    { query: { enabled: isOpen, gcTime: 0, refetchOnWindowFocus: false } },
  );
  const userId =
    selected === undefined || selected === UNASSIGNED ? undefined : selected;
  // Read as the field shows, and not again while it stays, when the tab
  // returns to the foreground (docs/behaviors.md, Loading).
  const chosen = useGetUser(userId ?? "", {
    query: { enabled: userId !== undefined, refetchOnWindowFocus: false },
  });
  const marked = me === undefined ? undefined : { id: me.id, label: "You" };

  let value: ReactNode;
  if (userId === undefined) {
    value = selected === UNASSIGNED ? "Unassigned" : "Any assignee";
  } else if (chosen.data !== undefined) {
    value = (
      <UserOptionLabel
        user={chosen.data.data}
        labels={userId === me?.id ? <Label>You</Label> : undefined}
      />
    );
  } else if (chosen.status === "error") {
    value = <span className="text-fg-muted">Unknown user</span>;
  } else {
    value = <Loading inValue />;
  }

  return (
    <FilterUserSelect
      label="Assignee"
      searchLabel="Search users"
      choices={CHOICES}
      users={users}
      read={read}
      marked={marked}
      selected={selected ?? ANY_ASSIGNEE}
      value={value}
      isOpen={isOpen}
      onOpenChange={setOpen}
      onChange={(key) => {
        onChange(key === ANY_ASSIGNEE ? undefined : key);
      }}
    />
  );
}
