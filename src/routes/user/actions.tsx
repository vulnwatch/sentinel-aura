import { IdCard, ShieldUser } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { UserDirectoryData } from "../../api/generated/model";
import { useGetUser } from "../../api/generated/users";
import { ScreenActionsMenu } from "../../components/actions-menu";
import { useOutcomeAfterRead } from "../../components/change-outcome";
import { MenuAction } from "../../components/menu";
import {
  FocusHandOff,
  focusHeadingAfterClose,
} from "../../components/screen-heading";
import { displayName } from "../../components/user";
import { useSignedInUser } from "../../session-gate";
import { EditProfileDialog } from "./edit-profile";
import { EditRolesDialog } from "./edit-roles";
import { profileRecord } from "./shared";

// Actions, the menu at the end of the heading row of the page of a user
// (src/routes/user.tsx; docs/design-system.md, Detail Screens), with the
// actions of the administration of the user, for a user who holds
// manage_users (Sentinel docs/features/identity/user-management.md, Access
// Level Requirements).

// The dialogs that an action opens.
type DialogId = "edit-profile" | "edit-roles";

interface UserActionsProps {
  // The user that the page shows.
  user: UserDirectoryData;
  // The identifier with which the page reads the user.
  identifier: string;
  // Whether the page is the signed-in user's own.
  own: boolean;
}

// Actions, named such as "Actions of Alice Smith", for a user who holds
// manage_users, and while it is open or a dialog of one of its items is
// open, which keep it as it opened (docs/behaviors.md, The Signed-in User):
// Edit profile… and Edit roles…, each of which opens its dialog
// (src/routes/user/edit-profile.tsx; src/routes/user/edit-roles.tsx). Once
// Sentinel confirms a change, the dialog closes, the focus returns to
// Actions, and the outcome is announced once the read of the user after it
// arrives, or shows in the message area when that read fails; the outcome
// of a change that ends after the user left the page shows there too, naming
// the user (docs/behaviors.md, Outcome of a Change). When the page no longer
// offers Actions as its menu closes, as after a read of the signed-in user
// took manage_users away, the focus moves to the screen's heading.
export function UserActions({ user, identifier, own }: UserActionsProps) {
  const signedIn = useSignedInUser();
  const offered = signedIn?.capabilities.includes("manage_users") === true;
  const read = useGetUser(identifier, { query: { enabled: false } });
  const name = displayName(user);
  const { username } = user;
  const record = useMemo(() => profileRecord(name, username), [name, username]);
  const outcome = useOutcomeAfterRead(read, record);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  // The dialog that is open, or opens once the menu has closed.
  const [dialog, setDialog] = useState<{ id: DialogId; open: boolean }>();
  if (!offered && !open && dialog === undefined) {
    return outcome.region;
  }

  // The dialog returns the focus, as it closes, to the element that has it
  // as it opens, so it opens once the menu has closed and React Aria has
  // returned the focus to Actions, in a later frame in some browsers, rather
  // than on the item, which leaves the page with the menu.
  const openDialog = (id: DialogId) => {
    setDialog({ id, open: false });
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setDialog({ id, open: true });
      });
    });
  };
  const dialogProps = {
    user,
    own,
    record,
    onClose: () => {
      setDialog(undefined);
    },
    onDone: (text: string) => {
      setDialog(undefined);
      outcome.after(text);
    },
  };
  return (
    <>
      <FocusHandOff>
        <ScreenActionsMenu
          label={`Actions of ${name}`}
          isOpen={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) {
              focusHeadingAfterClose(() => button.current);
            }
          }}
          busy={false}
          compact={false}
          ref={button}
        >
          <MenuAction
            id="edit-profile"
            icon={IdCard}
            onAction={() => {
              openDialog("edit-profile");
            }}
          >
            Edit profile…
          </MenuAction>
          <MenuAction
            id="edit-roles"
            icon={ShieldUser}
            onAction={() => {
              openDialog("edit-roles");
            }}
          >
            Edit roles…
          </MenuAction>
        </ScreenActionsMenu>
      </FocusHandOff>
      {outcome.region}
      {dialog?.open === true && dialog.id === "edit-profile" && (
        <EditProfileDialog {...dialogProps} />
      )}
      {dialog?.open === true && dialog.id === "edit-roles" && (
        <EditRolesDialog {...dialogProps} />
      )}
    </>
  );
}
