import {
  IdCard,
  LockKeyholeOpen,
  Power,
  PowerOff,
  RectangleEllipsis,
  ShieldUser,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Separator } from "react-aria-components";
import {
  isRequestFailure,
  presentChangeFailure,
  presentUserStatusFailure,
  type ChangeFailurePresentation,
  type RequestFailure,
} from "../../api/errors";
import type { UserDirectoryData } from "../../api/generated/model";
import {
  useGetUser,
  useReactivateUserAdmin,
  useUnlockUserAdmin,
} from "../../api/generated/users";
import { ScreenActionsMenu } from "../../components/actions-menu";
import {
  useChangeOutcome,
  useMounted,
  useOutcomeAfterRead,
} from "../../components/change-outcome";
import { MENU_SEPARATOR, MenuAction } from "../../components/menu";
import { useShowMessage } from "../../components/message-area";
import {
  FocusHandOff,
  focusHeadingAfterClose,
} from "../../components/screen-heading";
import { displayName } from "../../components/user";
import { useSignedInUser } from "../../session-gate";
import { DeactivateDialog } from "./deactivate";
import { EditProfileDialog } from "./edit-profile";
import { EditRolesDialog } from "./edit-roles";
import { ResetPasswordDialog } from "./reset-password";
import { profileRecord, useReadAfterUserChange } from "./shared";

// Actions, the menu at the end of the heading row of the page of a user
// (src/routes/user.tsx; docs/design-system.md, Detail Screens), with the
// actions of the administration of the user, for a user who holds
// manage_users (Sentinel docs/features/identity/user-management.md, Access
// Level Requirements).

// The actions of the menu, in its order: the edits of the profile and the
// roles; then, apart, those of the sign-in, Reset password… and Unlock; then,
// apart, the change of the active status, Deactivate… or Reactivate.
type ActionId =
  | "edit-profile"
  | "edit-roles"
  | "reset-password"
  | "unlock"
  | "deactivate"
  | "reactivate";

// The dialogs that an action opens.
type DialogId = "edit-profile" | "edit-roles" | "reset-password" | "deactivate";

// The text of the outcome of Unlock, which does not say that the account was
// locked: Sentinel does not tell, and clears the count of failed sign-ins
// whether or not it locks the account (Sentinel
// docs/features/identity/user-management.md, Unlock User).
export const UNLOCKED =
  "Account unlocked. If failed sign-ins had locked it, it can sign in again now.";

// The text of the outcome of Reactivate, which says what it does not restore
// (Sentinel docs/features/identity/user-service.md, reactivate_user()).
export const REACTIVATED =
  "Account reactivated. Its revoked API keys stay revoked, and its unassigned Tickets stay unassigned.";

// The actions that the menu offers on the page of the user: the edits and
// Reset password… for every user, the signed-in user and an inactive user
// included, since Sentinel resets the password of an inactive user to
// prepare a reactivation (Sentinel docs/features/identity/user-management.md,
// Reset User Password); Unlock for an active user, the only one who can sign
// in; Deactivate… for an active user other than the signed-in user, whom
// Sentinel does not let deactivate themselves (same document, Deactivate
// User); and Reactivate for an inactive user.
export function actionsOf(
  user: UserDirectoryData,
  own: boolean,
): readonly ActionId[] {
  const actions: ActionId[] = ["edit-profile", "edit-roles", "reset-password"];
  if (user.active) {
    actions.push("unlock");
    if (!own) {
      actions.push("deactivate");
    }
  } else {
    actions.push("reactivate");
  }
  return actions;
}

interface UserActionsProps {
  // The user that the page shows.
  user: UserDirectoryData;
  // The identifier with which the page reads the user.
  identifier: string;
}

// Actions, named such as "Actions of Alice Smith", for a user who holds
// manage_users, and while it is open, its change is in progress, or a dialog
// of one of its items is open, which keep it as it opened
// (docs/behaviors.md, The Signed-in User). Edit profile…, Edit roles…, Reset
// password…, and Deactivate… open their dialogs
// (src/routes/user/edit-profile.tsx; src/routes/user/edit-roles.tsx;
// src/routes/user/reset-password.tsx; src/routes/user/deactivate.tsx); Unlock
// and Reactivate apply at once, without confirmation (docs/behaviors.md,
// Confirmation): while one is in progress, its item is busy, the other items
// are unavailable, and the menu cannot be closed; once Sentinel answers, the
// menu closes and the focus returns to Actions. Once Sentinel confirms the
// change of a dialog, the dialog closes and the focus returns to Actions.
// The outcome of Edit profile, Edit roles, and Deactivate is announced once
// the read of the user after it arrives, or shows in the message area when
// that read fails; that of Reset password and Reactivate shows in the message
// area once that read arrives, and that of Unlock at once, since what they
// change, or what their outcome says, does not show where the user acted. A
// failure of Unlock or Reactivate shows in the message area. The outcome of
// a change that ends after the user left the page shows there too, naming
// the user (docs/behaviors.md, Outcome of a Change). When the page no longer
// offers Actions as its menu closes, as after a read of the signed-in user
// took manage_users away, the focus moves to the screen's heading.
export function UserActions({ user, identifier }: UserActionsProps) {
  const signedIn = useSignedInUser();
  const manages = signedIn?.capabilities.includes("manage_users") === true;
  const own = signedIn?.id === user.id;
  const read = useGetUser(identifier, { query: { enabled: false } });
  const name = displayName(user);
  const { username } = user;
  const record = useMemo(() => profileRecord(name, username), [name, username]);
  const outcome = useOutcomeAfterRead(read, record);
  const showMessage = useShowMessage();
  const mounted = useMounted();
  const readAfter = useReadAfterUserChange();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  // The dialog that is open, or opens once the menu has closed.
  const [dialog, setDialog] = useState<{ id: DialogId; open: boolean }>();
  const [offeredAtOpen, setOfferedAtOpen] = useState<readonly ActionId[]>([]);
  // A failure of the UI itself, which the router shows (src/router.ts).
  const [uiFailure, setUiFailure] = useState<{ error: unknown }>();
  // Unlock changes nothing that a read returns, so nothing is read again
  // (Sentinel docs/features/identity/user-service.md, unlock_user()).
  const unlock = useUnlockUserAdmin({
    mutation: useChangeOutcome(
      record,
      () => UNLOCKED,
      () => undefined,
      () => {
        showMessage({ tone: "success", text: UNLOCKED, goesOnItsOwn: true });
      },
    ),
  });
  const reactivate = useReactivateUserAdmin({
    mutation: useChangeOutcome(
      record,
      () => REACTIVATED,
      readAfter,
      () => {
        outcome.after(REACTIVATED, true);
      },
      presentUserStatusFailure,
    ),
  });
  const offered = manages ? actionsOf(user, own) : [];
  if (uiFailure !== undefined) {
    throw uiFailure.error;
  }
  const pending = unlock.isPending || reactivate.isPending;
  // The menu cannot be closed while a change is in progress, and a dialog
  // opens from an item of the menu, so the items that the menu offered as it
  // opened are never empty then.
  const shown = open || dialog !== undefined ? offeredAtOpen : offered;
  if (shown.length === 0) {
    return outcome.region;
  }

  // Once the menu has closed while the page no longer offers Actions, the
  // focus moves to the screen's heading (focusHeadingAfterClose).
  const handOffAfterClose = () => {
    focusHeadingAfterClose(() => button.current);
  };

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

  const run = async (action: "unlock" | "reactivate") => {
    if (pending) {
      return;
    }
    const present: (
      failure: RequestFailure,
    ) => ChangeFailurePresentation | undefined =
      action === "unlock" ? presentChangeFailure : presentUserStatusFailure;
    try {
      await (action === "unlock" ? unlock : reactivate).mutateAsync({
        user: user.id,
      });
    } catch (failure) {
      if (!mounted.current) {
        return;
      }
      if (!isRequestFailure(failure)) {
        setUiFailure({ error: failure });
        return;
      }
      const presentation = present(failure);
      if (presentation !== undefined) {
        showMessage({
          tone: presentation.unconfirmed ? "warning" : "danger",
          text: presentation.message,
          reference: presentation.reference,
        });
      }
    } finally {
      if (mounted.current) {
        setOpen(false);
        handOffAfterClose();
      }
    }
  };

  const dialogProps = {
    user,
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
            if (next) {
              setOfferedAtOpen(offered);
            } else {
              handOffAfterClose();
            }
          }}
          busy={pending}
          compact={false}
          ref={button}
        >
          {shown.includes("edit-profile") && (
            <MenuAction
              id="edit-profile"
              icon={IdCard}
              unavailable={pending}
              onAction={() => {
                openDialog("edit-profile");
              }}
            >
              Edit profile…
            </MenuAction>
          )}
          {shown.includes("edit-roles") && (
            <MenuAction
              id="edit-roles"
              icon={ShieldUser}
              unavailable={pending}
              onAction={() => {
                openDialog("edit-roles");
              }}
            >
              Edit roles…
            </MenuAction>
          )}
          {shown.includes("reset-password") && (
            <Separator className={MENU_SEPARATOR} />
          )}
          {shown.includes("reset-password") && (
            <MenuAction
              id="reset-password"
              icon={RectangleEllipsis}
              unavailable={pending}
              onAction={() => {
                openDialog("reset-password");
              }}
            >
              Reset password…
            </MenuAction>
          )}
          {shown.includes("unlock") && (
            <MenuAction
              id="unlock"
              icon={LockKeyholeOpen}
              busy={unlock.isPending ? "Unlocking." : undefined}
              unavailable={pending && !unlock.isPending}
              shouldCloseOnSelect={false}
              onAction={() => {
                void run("unlock");
              }}
            >
              Unlock
            </MenuAction>
          )}
          {(shown.includes("deactivate") || shown.includes("reactivate")) && (
            <Separator className={MENU_SEPARATOR} />
          )}
          {shown.includes("deactivate") && (
            <MenuAction
              id="deactivate"
              icon={PowerOff}
              unavailable={pending}
              onAction={() => {
                openDialog("deactivate");
              }}
            >
              Deactivate…
            </MenuAction>
          )}
          {shown.includes("reactivate") && (
            <MenuAction
              id="reactivate"
              icon={Power}
              busy={reactivate.isPending ? "Reactivating." : undefined}
              unavailable={pending && !reactivate.isPending}
              shouldCloseOnSelect={false}
              onAction={() => {
                void run("reactivate");
              }}
            >
              Reactivate
            </MenuAction>
          )}
        </ScreenActionsMenu>
      </FocusHandOff>
      {outcome.region}
      {dialog?.open === true && dialog.id === "edit-profile" && (
        <EditProfileDialog {...dialogProps} />
      )}
      {dialog?.open === true && dialog.id === "edit-roles" && (
        <EditRolesDialog {...dialogProps} />
      )}
      {dialog?.open === true && dialog.id === "reset-password" && (
        <ResetPasswordDialog
          {...dialogProps}
          own={own}
          onDone={(text) => {
            setDialog(undefined);
            outcome.after(text, true);
          }}
        />
      )}
      {dialog?.open === true && dialog.id === "deactivate" && (
        <DeactivateDialog {...dialogProps} />
      )}
    </>
  );
}
