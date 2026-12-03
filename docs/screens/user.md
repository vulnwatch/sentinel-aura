# User

This screen document records the page of a user, User, as built
(`docs/conventions.md`, Screen Documents). It follows the foundation
documents and states only what the page adds to them: the screen, its tabs,
and who sees each belong to `docs/screen-map.md` (Areas and Screens), the
addresses of a user to `docs/screen-map.md` (Contract URLs), the
representation of a user to `docs/behaviors.md` and `docs/design-system.md`
(Representation of a User), and the layout of a detail screen to
`docs/design-system.md` (Detail Screens). Backend behavior and the API
contract belong to Sentinel (`README.md`, Specification Boundary).

## Purpose

The page of a user shows who a user is: their avatar, name, username,
labels, email, and roles. Every user opens it for any user, and the
signed-in user's own page is their account, to which the account menu leads
(`docs/screen-map.md`, Users and Frequent Tasks, Every User; Areas and
Screens).

## Access

Every signed-in user opens the page of every user; reading it needs no
capability, as Sentinel's directory entry of a user is open to every user
(Sentinel `docs/features/identity/user-management.md`, Access Level
Requirements; Get User). The page offers no action, so it is the same for
every user, the user themselves included.

## Navigation

- Path: `/users/{username}` (`docs/screen-map.md`, Areas and Screens).
  Overview is at the path of the user.
- The page reads the user of the address with the address in lower case,
  when it is a username in Sentinel's format, 1 to 64 characters, starting
  with a letter, of letters, digits, dots, hyphens, and underscores (Sentinel
  `docs/conventions.md`, Username Format), or the id of a user, a UUID
  (Sentinel `docs/api-spec.md`, User Identifier Resolution). Any other
  address, such as one that starts with a digit or holds a slash, shows Not
  found without a request (`docs/behaviors.md`, Missing and Inaccessible
  Records).
- When the user read has another username than the address, such as for an
  address in upper case or with the user's id, the address with the
  username, with the same anchor, takes its place in the browser history
  (`docs/screen-map.md`, Contract URLs; Browser History). The page stays the
  same screen, so the focus stays where it is, as the Ticket screen keeps it
  after the address of a CVE (`docs/behaviors.md`, Accessibility, Focus
  after a navigation). After an address with the id, the page reads the
  user again with the username, so it names the kind of screen, User, until
  that read arrives.
- `/users/me`, in any letter case, and `/users/me/activity`,
  `/users/me/api-keys`, and `/users/me/identity-audit-log` lead to the same
  path of the signed-in user's page, with the same search parameters and
  anchor, in place of themselves in the browser history, without a read of
  their own (`docs/screen-map.md`, Contract URLs). Any other path under
  `/users/me` shows Not found.
- Overview accepts no search parameter: it removes every one from its URL,
  in place of the URL in the browser history, and keeps its anchor
  (`docs/behaviors.md`, Invalid Search Parameters).
- The page shows the tab Overview only. The paths of Activity, API keys, and
  Identity audit log, `/users/{username}/activity`,
  `/users/{username}/api-keys`, and `/users/{username}/identity-audit-log`,
  show Not found, as a screen that is not built yet does.
- Account in the account menu leads to the signed-in user's page, and API
  keys to its path `/users/{username}/api-keys`, both built from the user's
  current username (`docs/screen-map.md`, Sidebar). No other screen links to
  the page yet: a user that a screen shows opens no popover
  (`docs/behaviors.md`, Open Decisions). The page belongs to no entry of the
  sidebar.

## Content

The page reads the user from Get User, `GET /api/v1/users/{user}` (Sentinel
`docs/features/identity/user-management.md`, Get User). While it waits, its
heading is "User" and the page title "User – Sentinel", and the tabs show;
then the heading is the user's display name and the page title, such as
"Alice Smith – Sentinel", without moving the focus (`docs/behaviors.md`,
Accessibility, Focus after a navigation).

**Heading row**, at least 64 px high, so that the tabs keep their place as
the user arrives:

- The avatar at the large size, 64 px (`docs/design-system.md`,
  Representation of a User), hidden from assistive technologies.
- 12 px after it, on two lines: the display name, the level-one heading, in
  `text-20`, weight 600, in `fg-muted` for an inactive user, followed by the
  labels Bot and Inactive (`docs/design-system.md`, Labels); and below it
  `@` and the username in `text-14`, `fg-muted`, also when the username is
  the display name.
- The name and the username wrap where the row is too narrow, instead of
  ending with an ellipsis, so that the page shows them whole.

**Tabs**, named "User" for assistive technologies, 12 px below the heading
row: Overview.

**Overview**, as a description list (`docs/design-system.md`, Detail
Screens):

| Term | Value |
|---|---|
| Email | `email`, as text, not a link: only a web address becomes a link (`docs/behaviors.md`, Links to Other Sites). It breaks where it is longer than its place |
| Roles | `roles`, in the order of Sentinel, separated by commas, each named in sentence case: Admin, Vulnerability analyst, Restricted analyst (`docs/behaviors.md`, Domain Terms; Sentinel `docs/features/identity/rbac.md`, Role Wire Format; Predefined Roles). A role that the pinned contract does not list shows as received (`docs/behaviors.md`, Unknown Values). A user without roles shows "No roles" in `fg-muted` (`docs/behaviors.md`, Absent Values) |

The username, the display name, the active status, and the bot marker show
in the heading row. The assignment eligibility of the entry does not show.

## States

- Loading: the heading row, named "User", and the tabs show at once; the
  panel of Overview shows the loading indicator (`docs/behaviors.md`,
  Loading).
- The read of the user is the read of the page: when it fails before the
  user shows, its error replaces the page, its heading and tabs included
  (`docs/behaviors.md`, Where Errors Appear). A user who does not exist shows
  Not found.
- A new read of the user, such as when the tab returns to the foreground,
  that fails shows its warning above Overview, and a `403` or `404` replaces
  the page (`docs/behaviors.md`, Where Errors Appear).

| Request | Response | Shows |
|---|---|---|
| Get User | `404 USER_NOT_FOUND` | Not found, as every `404` of the read of a screen (`docs/behaviors.md`, Missing and Inaccessible Records) |

## Cross-references

- `docs/screen-map.md` — Users and Frequent Tasks; Areas and Screens;
  Sidebar; Links Between Areas; Browser History; Contract URLs; Roles
- `docs/behaviors.md` — Errors; Unknown Values; Links to Other Sites;
  Loading and Empty States; Accessibility; Wording; Representation of a
  User; Open Decisions
- `docs/design-system.md` — Labels; Detail Screens; Main Content;
  Representation of a User; Avatar
- Sentinel `docs/features/identity/user-management.md` — Access Level
  Requirements; Get User
- Sentinel `docs/features/identity/authentication.md` — Get Current User
- Sentinel `docs/api-spec.md` — User Identifier Resolution; User References
  in Responses
- Sentinel `docs/conventions.md` — Username Format
- Sentinel `docs/features/identity/rbac.md` — Role Wire Format; Predefined
  Roles
