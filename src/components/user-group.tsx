import { Toolbar } from "react-aria-components";
import type { UserFields } from "./user";
import { UserAvatarButton } from "./user-popover";

interface UserGroupProps {
  // The users of the group, each once, in the order in which they show.
  users: readonly UserFields[];
  // The identifier of the heading that names the group.
  labelledBy: string;
}

// A group of users, such as the participants of a Ticket
// (docs/design-system.md, Representation of a User): every user in the
// compact form at the medium size, 6 px apart, in rows that wrap, as a list
// within a toolbar named by its heading. The toolbar is one stop of the Tab
// key, within which the arrow keys move from user to user, and the Tab key
// leaves it from the user who has the focus; the focus returns to that user
// when it comes back. Each user is the button of the popover of the user,
// which Enter or Space opens (src/components/user-popover.tsx), takes the
// focus, with the focus ring around the shape of the avatar, and shows its
// name in a tooltip, on hover and on keyboard focus, which ends with "(bot)"
// or "(inactive)" as the compact form does (docs/behaviors.md,
// Representation of a User).
export function UserGroup({ users, labelledBy }: UserGroupProps) {
  return (
    <Toolbar aria-labelledby={labelledBy}>
      <ul className="flex flex-wrap gap-1.5">
        {users.map((user) => (
          <li key={user.id} className="flex">
            <UserAvatarButton user={user} size="medium" />
          </li>
        ))}
      </ul>
    </Toolbar>
  );
}
