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

The page of a user shows who a user is: their avatar, name, username, labels,
email, and roles, in its heading. Every user opens it for any user, and the
signed-in user's own page is their account, to which the account menu leads
(`docs/screen-map.md`, Users and Frequent Tasks, Every User; Areas and
Screens). On their own page, a user reviews their own actions on Tickets in
Activity, its first tab, by day, so that they find what they did, such as
yesterday, on a Ticket that they no longer remember, also once the Ticket is
resolved; manages their API keys, with which their scripts and the
operators of a bot account use Sentinel's API; and reviews the identity
events of their account, such as a change of their roles, and who made each,
so that they know whom to ask. An administrator reviews the complete profile
of every user, corrects their email and full name, marks a bot account, and
assigns and removes their roles; resets the password of a local user,
unlocks an account that failed sign-ins locked, and deactivates and
reactivates users; reviews and revokes the API keys of every
user; and reviews the identity events of every user, on their pages
(`docs/screen-map.md`, Users and Frequent Tasks).

## Access

Every signed-in user opens the page of every user; its heading needs no
capability, as Sentinel's directory entry of a user is open to every user
(Sentinel `docs/features/identity/user-management.md`, Access Level
Requirements; Get User). The tabs show as `docs/screen-map.md` (Areas and
Screens) states:

- **Activity** shows on the signed-in user's own page alone, also to a user
  who holds `manage_users`, since List My Ticket Events lists only the
  caller's own events (Sentinel `docs/features/tickets/ticket-audit-log.md`,
  List My Ticket Events). It needs no capability: a user without a role
  lists the events that they recorded while they held one. Its path on the
  page of another user leads away (Navigation).
- **Profile** shows on every page, the signed-in user's own included, to a
  user who holds `manage_users`, who reads the complete profile of every user
  (Sentinel `docs/features/identity/user-management.md`, Access Level
  Requirements; Get User (Admin)). Elsewhere it is hidden, except at its own
  path, as API keys is.
- **API keys** shows on the signed-in user's own page, who lists, creates,
  and revokes their keys, and on every page to a user who holds
  `manage_users`, who lists and revokes the keys of that user but creates
  none, since Sentinel creates a key only for the user who requests it
  (Sentinel `docs/features/identity/api-key-management.md`, Lifecycle and
  Retention; List All API Keys; Revoke API Key). An administrator's own page
  is their own account, whose keys they manage as every user does.
  Elsewhere the tab is hidden (`docs/screen-map.md`, Roles, Principles),
  except at its own path, where the tab shows as the selected tab, so that
  the row of tabs shows where the user is, and its panel shows the API's
  refusal (States).
- **Identity audit log** shows on the signed-in user's own page, who lists
  the identity events of their account, and on every page to a user who
  holds `manage_users`, who lists those of that user, which Sentinel returns
  as the same events (Sentinel `docs/features/identity/identity-audit-log.md`,
  List Identity Audit Events; List My Identity Audit Events). Elsewhere it is
  hidden, except at its own path, as API keys is.
- **Actions**, the menu of the administration of a user at the end of the
  heading row (Actions), shows on every page, the signed-in user's own
  included, to a user who holds `manage_users`, which every administrator
  operation of Sentinel requires (Sentinel
  `docs/features/identity/user-management.md`, Access Level Requirements).

| Signed-in user | Their own page | The page of another user |
|---|---|---|
| Every user | Activity; API keys: listed, created, and revoked; Identity audit log; the path of Profile shows the refusal | The heading alone; the paths of Profile, API keys, and Identity audit log show the refusal |
| With `manage_users` | Actions; Activity; Profile; API keys: listed, created, and revoked; Identity audit log | Actions; Profile; API keys: listed and revoked; Identity audit log |

## Navigation

- Path: `/users/{username}` (`docs/screen-map.md`, Areas and Screens).
  Activity is at `/users/{username}/activity`, Profile at
  `/users/{username}/profile`, API keys at `/users/{username}/api-keys`, and
  Identity audit log at `/users/{username}/identity-audit-log`.
- The page reads the user of the address with the address in lower case,
  when it is a username in Sentinel's format, 1 to 64 characters, starting
  with a letter, of letters, digits, dots, hyphens, and underscores (Sentinel
  `docs/conventions.md`, Username Format), or the id of a user, a UUID
  (Sentinel `docs/api-spec.md`, User Identifier Resolution). Any other
  address, such as one that starts with a digit or holds a slash, shows Not
  found without a request (`docs/behaviors.md`, Missing and Inaccessible
  Records).
- An address with another form that leads to the user, such as in upper case
  or with the user's id, leads to the address with the username, as
  `docs/screen-map.md` (Contract URLs) states. The page stays the same
  screen, so the focus stays where it is, as the Ticket screen keeps it after
  the address of a CVE (`docs/behaviors.md`, Accessibility, Focus after a
  navigation); back or forward to that entry later moves it as any change of
  screen does. After an address with the id, the read of the user with the
  username is the first read of the page at its new address: the page names
  the kind of screen, User, until it arrives, and its failure replaces the
  page (States).
- The path of the user leads to the path of the first tab that the
  signed-in user is shown (Access), with the same address, search
  parameters, and anchor, in place of itself in the browser history, as
  `/users/me` leads to the page (`docs/screen-map.md`, Areas and Screens;
  Contract URLs; Browser History). It does so at once, since the tabs are
  known before the user arrives (Content), and whenever the signed-in user
  comes to be shown a tab, such as after a read of the signed-in user that
  gives them `manage_users`. The tab then leads to the address with the
  username, and removes the search parameters that it does not accept, as
  at any of its addresses. The page stays the same screen, so the focus
  stays where it is, as after an address in another form. Where the
  signed-in user is shown no tab, the path of the user shows the heading
  alone and accepts no search parameter: it removes every one from its URL,
  in place of the URL in the browser history, and keeps its anchor
  (`docs/behaviors.md`, Invalid Search Parameters).
- `/users/me` and the paths of the tabs under it lead to the signed-in
  user's page, as `docs/screen-map.md` (Contract URLs) states, without a
  read of their own. Any other path under `/users/me` shows Not found.
- Activity at the address of another user leads at once, before the user
  arrives, to the path of the user, without its search parameters and
  anchor, which belong to Activity, in place of itself in the browser
  history (`docs/screen-map.md`, Areas and Screens; Browser History); the
  path of the user then leads on as above. Which user the address names is
  known from it, as for the tabs (Content).
- Activity accepts these search parameters, each value as text and `kind`
  once for each of its values, such as `kind=status&kind=packages`:

  | Parameter | Values | Without it |
  |---|---|---|
  | `search` | The search term, at most 500 characters, without surrounding whitespace and without U+0000 (Sentinel `docs/api-spec.md`, Query Parameter Length Limit; Inadmissible Characters in Request Input) | No search |
  | `kind` | One or more of the values of `kind` of the Audit log of a Ticket, the kinds of its events (`docs/screens/ticket.md`, Navigation; Audit log) | Every kind |
  | `from`, `to` | A date, such as `2026-11-08`, from 1 Jan 1970 to the last day that a date takes (`docs/behaviors.md`, Dates and Times, Input); `from` not after `to` | No bound |
  | `page` | A whole number from 1 to 2147483647 (Sentinel `docs/api-spec.md`, Pagination) | The first page |

  The tab removes every other parameter and value, a parameter other than
  `kind` that the URL gives more than once, and a range whose start follows
  its end, keeps the kinds that it knows once each in the order of the Audit
  log of a Ticket, and removes `page=1`, all in place of the URL in the
  browser history, before it reads anything (`docs/behaviors.md`, Invalid
  Search Parameters). A search, a change of the filters, and a page are each
  an entry of the browser history (`docs/design-system.md`, Lists). A tab
  opens at its path without parameters.
- API keys accepts these search parameters, each value as text:

  | Parameter | Values | Without it |
  |---|---|---|
  | `status` | One of `active`, `expired`, `revoked` | Every status |
  | `sort` | `last-used`: the column Last used | The column Created |
  | `order` | `asc` or `desc` | `desc`, the first direction of each column |
  | `page` | A whole number from 1 to 2147483647, the largest page that Sentinel accepts (Sentinel `docs/api-spec.md`, Pagination) | The first page |

  Any other search parameter, a value that the tab does not accept, and a
  sorting that it does not accept, with its order, are removed from the URL,
  and a parameter that names the value of the last column, such as `page=1`,
  `sort=created`, or `order=desc`, is left out, in place of the URL in the
  browser history, before the tab reads anything (`docs/behaviors.md`,
  Invalid Search Parameters).
- Identity audit log accepts these search parameters, each value as text and
  `kind` once for each of its values, such as `kind=roles&kind=api-keys`:

  | Parameter | Values | Without it |
  |---|---|---|
  | `kind` | One or more of `account`, `roles`, `profile`, `api-keys`, the kinds of its events (Identity audit log) | Every kind |
  | `from`, `to` | A date, such as `2026-11-08`, from 1 Jan 1970 to the last day that a date takes (`docs/behaviors.md`, Dates and Times, Input); `from` not after `to` | No bound |
  | `page` | A whole number from 1 to 2147483647 (Sentinel `docs/api-spec.md`, Pagination) | The first page |

  The tab removes every other parameter and value, a parameter other than
  `kind` that the URL gives more than once, and a range whose start follows
  its end, keeps the kinds that it knows once each in the order of the table
  above, and removes `page=1`, all in place of the URL in the browser
  history, before it reads anything (`docs/behaviors.md`, Invalid Search
  Parameters). A change of the filters and a page are each an entry of the
  browser history (`docs/design-system.md`, Lists).
- Profile accepts no search parameter: it removes every one from its URL, in
  place of the URL in the browser history, and keeps its anchor, before it
  reads anything (`docs/behaviors.md`, Invalid Search Parameters).
- Account in the account menu leads to the signed-in user's page, and API
  keys to its path `/users/{username}/api-keys`, both built from the user's
  current username (`docs/screen-map.md`, Sidebar). A user whom a screen
  shows as a detail of another record links to the page and shows the
  preview of the user (`docs/behaviors.md`, Representation of a User).
  The page belongs to no entry of the sidebar.

## Content

The page reads the user from Get User, `GET /api/v1/users/{user}` (Sentinel
`docs/features/identity/user-management.md`, Get User). While it waits, its
heading is "User" and the page title "User – Sentinel", and the tabs show;
then the heading is the user's display name and the page title, such as
"Alice Smith – Sentinel", without moving the focus (`docs/behaviors.md`,
Accessibility, Focus after a navigation).

**Heading row**: the user as the heading of the page of a user
(`docs/design-system.md`, Representation of a User), the display name as
the level-one heading, with the email, `email`, and the roles, `roles`, of
the entry (`docs/behaviors.md`, Representation of a User, Roles). The
assignment eligibility of the entry does not show. Actions ends the row,
36 px high, centered on the avatar, or goes below the user, at the end of
the row, where the row is too narrow for both (Actions). Until the user
arrives, the row shows the heading "User" alone, without the avatar or its
place, and without Actions, and keeps its height, so that the tabs do not
move.

**Tabs**, named "User" for assistive technologies, 12 px below the heading
row: Activity, Profile, API keys, and Identity audit log, where each shows
(Access).
Which tabs show is known before the user arrives, from the address, which
names the signed-in user by their username or id, or another user, and from
the capabilities of the signed-in user, so that the tabs show at once
(`docs/behaviors.md`, Loading). Without a tab to show, the page has no row
of tabs.

### Activity

The signed-in user's own events on the Tickets that they can see, from List
My Ticket Events, `GET /api/v1/users/me/tickets/audit-log`, newest first,
50 a page, which sends the search, the event types of the kinds, the period,
and the page of the URL (Navigation; Sentinel
`docs/features/tickets/ticket-audit-log.md`, List My Ticket Events).

- **The toolbar**, above the timeline (`docs/design-system.md`, Timelines;
  Lists): a line in `text-14`, `fg-muted`, "Your actions on the Tickets that
  you can see. What Sentinel did as a result shows in the audit log of each
  Ticket.", since Sentinel lists neither the consequences that it attributes
  to itself, such as the status that follows a reopen, nor the events of a
  Ticket that the user no longer sees (Sentinel
  `docs/features/tickets/ticket-audit-log.md`, List My Ticket Events); then
  the search field,
  "Search events", which takes at most 500 characters and sends `search`,
  matched as in the Audit log of a Ticket against the values as Sentinel
  records them (`docs/screens/ticket.md`, Audit log); Filters; and Clear
  filters. Filters holds, in this order:
  - **Kind**, a group of checkboxes, the kinds of the Audit log of a Ticket
    with their icons, each of which sends its event types as `event_type`
    (`docs/screens/ticket.md`, Audit log).
  - **Period**, the date fields From and To, as in the Audit log of a Ticket
    (`docs/screens/ticket.md`, Audit log), except that the fields take the
    days from 1 Jan 1970 to today, and are empty without a bound: Sentinel
    lists the events newest first only, so the tab does not read the first
    one. A typed date outside those days says "Enter a date from 1 Jan 1970
    to 5 Dec 2026.", with today as its last day.
- **The events**, as a timeline of the signed-in user's own actions
  (`docs/design-system.md`, Timelines): grouped by day, each day a
  level-two heading, such as "Friday, 4 Dec 2026", and within a day by
  Ticket, each group a level-three heading with `ticket_id` as a link to the
  Ticket, `lock` when `is_confidential` is true (`docs/design-system.md`,
  Confidential Tickets), and `cve_id`, or nothing for a Ticket without a CVE.
  Both describe the Ticket as it is now, not when the event was recorded
  (same Sentinel section). Each event shows its time, the icon of its kind,
  and the sentence of its type in the Audit log of a Ticket, without the
  actor, such as "Set fictional-openssl · SLE-15-SP6 from Analysis to
  Affected" or "Assigned the Ticket to @asmith", followed by every comment
  that the sentence does not use (`docs/screens/ticket.md`, Audit log). An
  event type that the pinned contract does not list shows its time and none
  of its values (`docs/behaviors.md`, Unknown Values).
- **Pagination**, below the timeline, when the events have more than one
  page, with the behavior of the pagination of the Audit log of a Ticket
  (`docs/screens/ticket.md`, Audit log).

### Profile

The complete profile of the user, from Get User (Admin),
`GET /api/v1/admin/users/{user}`, read with the user's `id`, which does not
change as a username can (Sentinel `docs/features/identity/user-management.md`,
Get User (Admin)): what the heading does not show, in two parts
(`docs/design-system.md`, Detail Screens).

- **Details**, a description list at most 560 px wide:
  - **Type**: `source`, Local or External, by how the user signs in, or as
    received for a type that the pinned contract does not list
    (`docs/behaviors.md`, Domain Terms; Unknown Values).
  - **External ID**: `external_id`, the identifier of the user at the
    external identity provider, in monospace, which breaks at any character
    where its line is too narrow, or an absent value for a local user.
  - **Manager**: `manager`, in the full form at the small size with the
    username, a link to their page with the preview of the user
    (`docs/behaviors.md`, Representation of a User), or an absent value.
    Only an external user has a manager (Sentinel
    `docs/features/identity/user-service.md`, External User Data Ownership).
  - **Assignee of**: `assignment_eligibility`, for which Tickets the user
    can be the assignee, in the words of the meaning that Sentinel gives each
    value, which names none: "Every Ticket" for `all`, "Tickets that aren't
    confidential" for `non_confidential`, and "No Ticket" for `none` (Sentinel
    `docs/features/identity/rbac.md`, Assignment Eligibility Wire Format), or
    the value as received for one that the pinned contract does not list.
  - **Last sign-in**: `last_login_at`, or "Never" in `fg-muted`.
  - **Created** and **Updated**: `created_at` and `updated_at`.
- **Roles**: the roles of the user, as a table named "Roles"
  (`docs/design-system.md`, Tables), in the order of Sentinel, by role and
  then by origin, a row for each origin of a role (Sentinel
  `docs/features/identity/rbac.md`, Role Wire Format; Role Origins and
  Coexistence): **Role**, by its name (`docs/behaviors.md`, Representation
  of a User, Roles); **Origin**, "Manual" for a role that an administrator
  assigned, `_manual`, or "External group" and the name of the group that
  grants it, which breaks where it is longer than the column; **Assigned
  by**, `assigned_by`, in the full form at the small size with a link to
  their page and the preview of the user, or System when Sentinel records no
  user, as for a role of the CLI or of an external group (Sentinel
  `docs/features/identity/user-management.md`, Get User (Admin)); and
  **Assigned**, `created_at`. A user without roles shows "No roles.".

### API keys

The keys of the user, a page of 20, from List My API Keys,
`GET /api/v1/api-keys`, on the signed-in user's own page, and from List All
API Keys, `GET /api/v1/admin/api-keys`, with the user's `id` as `owner`, on
the page of another user (Sentinel
`docs/features/identity/api-key-management.md`, List My API Keys; List All
API Keys). Both send the status filter, the sorting, and the page of the URL
(Navigation).

**Toolbar** (`docs/design-system.md`, Lists), at the top of the tab: a line
in `text-14`, `fg-muted`, "Scripts that use one of your API keys act as you,
with your roles." on the user's own page, and "Only the owner of an API key
can create it." on the page of another user; then, on the user's own page,
Create API key, a secondary button 32 px high with `plus` (Actions); then
Filters, with Status, a select of Any status, Active, Expired, and Revoked,
since Sentinel filters by one status (`docs/design-system.md`, Lists); and
Clear filters while a status applies.

**Table** (`docs/design-system.md`, Tables), named "API keys", 16 px below
the toolbar, its columns:

- **Name**: `name`, at weight 500, and below it `prefix`, the first 12
  characters of the key, by which a user tells which key a script holds,
  in monospace, `text-13`, `fg-muted` (Sentinel
  `docs/features/identity/api-key-management.md`, Key Format and
  Visibility). Both break where they are longer than the column, which
  grows, since a key has no screen of its own.
- **Status**: `status` by its name, Active, Expired, or Revoked (Sentinel
  `docs/features/identity/api-key-management.md`, Derived Status), or as
  received for a status that the pinned contract does not list
  (`docs/behaviors.md`, Unknown Values).
- **Created**: `created_at`, sortable.
- **Last used**: `last_used_at`, sortable, or "Never" in `fg-muted`.
- **Expires**: `expires_at`, or "Never" in `fg-muted` for a key that never
  expires.
- **Revoked**: `revoked_at`, and below it who revoked the key, `revoked_by`,
  in the full form at the small size with a link to their page and the
  preview of the user, or System when Sentinel records no user, as after a
  revocation from the CLI or after the deactivation of the owner by the CLI
  or an external sync (Sentinel
  `docs/features/identity/api-key-management.md`, Lifecycle and Retention;
  `docs/behaviors.md`, Representation of a User); an absent value for a key
  that is not revoked.
- **Actions**, which only assistive technologies name: Revoke (Actions), for
  a user who can revoke the keys, on the row of a key that is active or
  expired, since an expired key that is not revoked still holds its name
  (Sentinel `docs/features/identity/api-key-management.md`, API Key Name
  Rule).

The keys show newest first, by Created descending. Pressing the header of
Last used sorts by it, descending, the most recently used first, and pressing
the header of the column that sorts the keys reverses the direction; a key
never used comes last in either direction (Sentinel `docs/api-spec.md`,
Nullable Sort Field Ordering). The pagination follows the table, 16 px
below, when the keys take more than one page (`docs/design-system.md`,
Lists).

The empty states (`docs/behaviors.md`, Empty States), inside the frame of the
table: "No API keys.", with Create API key on the user's own page; "No API
keys match the filters.", with Clear filters; and "There are no API keys on
this page.", with "Go to the first page". A change of the page, the filter,
or the sorting announces what the table shows, such as "3 API keys" or
"21–25 of 25 API keys" (`docs/behaviors.md`, Accessibility, Focus after a
navigation).

### Identity audit log

The identity events of the user's account, newest first, 50 a page, from
List My Identity Audit Events, `GET /api/v1/users/me/audit-log`, on the
signed-in user's own page, and from List Identity Audit Events,
`GET /api/v1/admin/identity/audit-log`, with the user's `id` as
`target_user`, which does not change as a username can, on the page of
another user (Sentinel `docs/features/identity/identity-audit-log.md`, List
My Identity Audit Events; List Identity Audit Events). Both send the event
types of the kinds, the period, and the page of the URL (Navigation).
List My Identity Audit Events offers neither a search nor a filter of the
actor, so the tab offers neither, on any page.

- **The toolbar**, above the timeline (`docs/design-system.md`, Timelines;
  Lists): a line in `text-14`, `fg-muted`, "The changes to your account and
  who made them. Sign-ins don't show here." on the user's own page, and "The
  changes to this user's account and who made them. Sign-ins don't show
  here." on the page of another user, since Sentinel records no session as
  an identity event (Sentinel
  `docs/features/identity/identity-audit-log.md`, Service Contract); then
  Filters and Clear filters. Filters holds, in this
  order:
  - **Kind**, a group of checkboxes, each with the icon of its kind
    (`docs/design-system.md`, Icons by Need), that sends the event types of
    each kind chosen as `event_type`:

    | Kind | Event types |
    |---|---|
    | Account | `user_created`, `user_deactivated`, `user_reactivated`, `password_reset` |
    | Roles | `role_added`, `role_removed` |
    | Profile | `username_changed`, `email_changed`, `full_name_changed`, `bot_changed`, `manager_changed` |
    | API keys | `api_key_created`, `api_key_revoked` |

  - **Period**, the date fields From and To, as in Activity: the days from 1
    Jan 1970 to today, empty without a bound.
- **The events**, as a timeline (`docs/design-system.md`, Timelines),
  grouped by day, each day a level-two heading, such as "Friday, 4 Dec
  2026". Each event shows its time, the icon of its kind, or
  `circle-question-mark` for an event type that the pinned contract does not
  list, and its sentence, which starts with its actor, a link to their page
  with the preview of the user, or System without one, such as for an event
  of the CLI (`docs/behaviors.md`, Representation of a User; Sentinel
  `docs/features/identity/identity-audit-log.md`, Actor Contract). A
  username that the event records, of the user or of their manager, shows
  as `@` and that username, at weight 500, and neither links nor shows a
  preview, as in the Audit log of a Ticket (`docs/screens/ticket.md`, Audit
  log), and a role by its name (`docs/behaviors.md`, Representation of a
  User, Roles). The sentence of each type, after the actor:

  | Event type | Sentence after the actor |
  |---|---|
  | `user_created` | "created the account @asmith" |
  | `user_deactivated` | "deactivated the account", followed by the reason of `detail` as a comment, such as " · deactivated via CLI (manage-user deactivate)", except the reason of every deactivation through the API, `deactivated by admin via API`, which says no more than the sentence (Sentinel `docs/features/identity/user-management.md`, Deactivate User) |
  | `user_reactivated` | "reactivated the account" |
  | `password_reset` | "reset the password" |
  | `role_added`, `role_removed` | "added the role Vulnerability analyst", "removed the role Admin"; for a role of an external group, followed by "through the external group SecurityTeam", from `mapping` |
  | `username_changed` | "changed the username from @asmith to @alice.smith" |
  | `email_changed` | "changed the email from alice.smith@example.com to alice@example.com" |
  | `full_name_changed` | "changed the full name from “Alice Smith” to “Alice Smith-Jones”"; "set the full name to “…”" without an earlier one; "removed the full name “…”" without a new one |
  | `bot_changed` | "marked the account as a bot account", "marked the account as not a bot account" |
  | `manager_changed` | "set the manager to @jdoe"; "changed the manager from @jdoe to @bwilson"; "removed the manager @jdoe" |
  | `api_key_created` | "created the API key ci.production" |
  | `api_key_revoked` | "revoked the API key ci.production"; for a revocation as the user was deactivated, followed by ", as the account was deactivated" (Sentinel `docs/features/identity/identity-audit-log.md`, detail JSONB Schema Contract); any other reason follows as a comment |

  The sentence of every other event whose `detail` carries the `source`
  `external_sync`, without the group of a role, ends with ", in an external
  sync", before its comment, such as "System deactivated the account, in an
  external sync · external_sync_missing". A value without a place to break,
  such as an email or the name of a group, wraps at any character where its
  line is too narrow, and a text keeps none of its line breaks, as in the
  Audit log of a Ticket (`docs/screens/ticket.md`, Audit log). An event
  whose fields lack what its sentence needs says what its fields hold, such
  as "added a role". An event type that the pinned contract does not list
  shows its actor followed by its type as received, with its time and none
  of its values (`docs/behaviors.md`, Unknown Values). Sentinel never
  returns the events of the role mappings, which affect no single user, for
  a user (same Sentinel section, List My Identity Audit Events), so the
  kinds do not offer them, and one would show as an unknown type does.
- **Pagination**, below the timeline, when the events have more than one
  page, with the behavior of the pagination of the Audit log of a Ticket
  (`docs/screens/ticket.md`, Audit log).

## Actions

**Actions**, the menu at the end of the heading row (`docs/design-system.md`,
Detail Screens), named such as "Actions of Alice Smith", for a user who holds
`manage_users` (Access), holds the actions of the administration of the
user, in three groups, apart by `border` lines (`docs/design-system.md`,
Menus, Popovers, and Tooltips), each with its icon (`docs/design-system.md`,
Icons by Need):

- **Edit profile…**, with `id-card`, and **Edit roles…**, with
  `shield-user`, the icons of the kinds Profile and Roles of Identity audit
  log;
- **Reset password…**, with `rectangle-ellipsis`, on every page, the
  signed-in user's own and that of an inactive user included, since Sentinel
  resets the password of an inactive user to prepare their reactivation
  (Sentinel `docs/features/identity/user-management.md`, Reset User
  Password); and **Unlock…**, with `lock-keyhole-open`, for an active user,
  the signed-in user included, since a lockout ends no session (Sentinel
  `docs/features/identity/local-authentication.md`, Account lockout);
- **Deactivate…**, with `power-off`, for an active user other than the
  signed-in user, whom Sentinel does not let deactivate themselves (Sentinel
  `docs/features/identity/user-management.md`, Deactivate User); or
  **Reactivate**, with `power`, for an inactive user.

The menu offers the actions whatever the type of the user, local or
external: at the pinned version no user is external, since Sentinel's
external provisioning is deferred (Sentinel
`docs/features/identity/identity-provisioning.md`, Status), and Sentinel's
refusal of an action on an external user shows its message (States).
Edit profile…, Edit roles…, Reset password…, Unlock…, and Deactivate… open
their dialogs once the menu has closed. Reactivate applies at once, without
confirmation, since Deactivate… reverses it (`docs/behaviors.md`,
Confirmation): while it is in progress, its item is busy, read
"Reactivating.", the other items are unavailable, and the menu cannot be
closed; once Sentinel answers, the menu closes and the focus returns to
Actions (`docs/design-system.md`, Menus, Popovers, and Tooltips). While the menu, its change, or one of its
dialogs is open, Actions stays with the items that it offered as it opened,
also when a read of the signed-in user takes `manage_users` away
(`docs/behaviors.md`, The Signed-in User); once the menu closes without
Actions, the focus moves to the screen's heading. Once Sentinel confirms the
change of a dialog, the dialog closes and the focus returns to Actions.
The outcome of Edit profile, Edit roles, and Deactivate, "Profile changed.",
"Roles changed.", or "Account deactivated.", is announced once the read of
the user after it arrives, which shows it, or shows in the message area when
that read fails. The outcome of Reset password and Reactivate shows in the
message area once that read ends, whether it arrives or fails, and that of
Unlock at once, since what they change, or what their outcome says, does not
show where the user acted (`docs/behaviors.md`, Outcome of a Change): each as
a message that goes on its own, since what it says shows elsewhere too, in
the identity audit log and in the API keys of the user. A change that ends after the user
left the page shows its outcome in the message area, naming the user, with a
link to their Profile. After every change but Unlock, whatever its outcome,
the UI reads again everything that it read, except what `docs/behaviors.md`
(Loading) reads once, such as what the preview of a user reads as it shows:
the user shows in most reads, as a user reference that carries their
current name, bot marker, and picture, such as the assignee of a Ticket or
the actor of an event (Sentinel `docs/api-spec.md`, User References in
Responses); the signed-in user's roles give their capabilities when the
change is theirs; and marking a bot account, removing a role, and a
deactivation can unassign the user from Tickets (Sentinel
`docs/features/identity/user-management.md`, Bot Accounts; Set User Roles;
Deactivate User). Unlock reads nothing again,
since Sentinel changes nothing that a read returns (Sentinel
`docs/features/identity/user-service.md`, `unlock_user()`).

- **Edit profile…**: Update User (Admin), `PATCH /api/v1/admin/users/{user}`
  (Sentinel `docs/features/identity/user-management.md`, Update User
  (Admin)), in a dialog whose content is a form alone
  (`docs/design-system.md`, Dialogs; Forms), titled such as "Edit the profile
  of Alice Smith", which shows the user as it opened until it closes:
  - **Email**, which takes the focus as the dialog opens, described "Sentinel
    keeps it in lower case."; before sending, "Enter an email." without one.
  - **Full name** (optional), described "Without one, the user shows by their
    username."; before sending, "Enter at most 255 characters." for a longer
    name, counted as Sentinel counts it (Sentinel `docs/api-spec.md`,
    Published Input Constraints).
  - **Bot account**, a checkbox that stands alone, whose meaning says before
    Save what marking a bot account does: "An automation operates the
    account, not a person. A bot account is never the assignee of a Ticket,
    so marking it unassigns its Tickets in New, Analysis, and Analyzed, which
    unmarking it doesn't assign again." (Sentinel
    `docs/features/identity/user-management.md`, Bot Accounts).
  - Cancel and Save, a primary button.

  Save closes the dialog without a request when no member would change;
  otherwise it sends only the members that change (Sentinel
  `docs/api-spec.md`, Partial Update Semantics): the email as typed, which
  Sentinel trims and turns to lower case, the full name as typed, or `null`
  for a field empty or of whitespace alone, and the bot marker. It asks for
  no confirmation (`docs/behaviors.md`, Confirmation): another edit reverses
  the email, the full name, and the marker, and the Tickets that marking a
  bot account unassigns take more than one action to assign again. With
  changed input, Cancel, Escape, and every navigation of the UI ask "Discard
  changes?" first, with "The profile of Alice Smith isn't changed.". While
  the change is in progress, the fields are read-only.
- **Edit roles…**: Set User Roles, `POST /api/v1/admin/users/{user}/roles`
  (Sentinel `docs/features/identity/user-management.md`, Set User Roles), in
  a dialog whose content is a form alone, titled such as "Edit the roles of
  Alice Smith". It reads the complete profile of the user as it opens,
  since only the complete profile tells the origin of each role, and shows
  at once the one that Profile has read, which it shares: until a read of it
  arrives, the dialog takes the focus itself, and the loading indicator
  shows in place of the form, and its failure there, as the failure of a
  part (`docs/behaviors.md`, Where Errors Appear; Accessibility, Dialogs). It
  then shows:
  - **Roles**, a group of checkboxes in a form (`docs/design-system.md`,
    Forms), one for each role that the pinned contract lists, in the order
    in which Sentinel returns roles (Sentinel
    `docs/features/identity/rbac.md`, Role Wire Format), checked for a role
    that the user holds from an administrator, the only origin that Set User
    Roles changes (same document, Role Origins and Coexistence), as the
    latest read of the profile says until the user changes the checkbox,
    which then keeps the user's choice. A later read that fails changes
    nothing in the dialog, which keeps the profile of the last read that
    arrived, as a read that gives a field its initial value does
    (`docs/behaviors.md`, Where Errors Appear). Each checkbox has the
    name of its role, and as its meaning what the role gives (same Sentinel
    document, Predefined Roles; Business Rule 10): "Manages users, settings,
    and fetchers, sets any track to Fixed, and sees every Ticket,
    confidential included. Other Ticket work needs an analyst role." for
    Admin; "Works on the Tickets that aren't confidential. A person who holds
    it can be their assignee." for Restricted analyst; "Works on every Ticket
    and manages confidentiality. A person who holds it can be the assignee
    of every Ticket." for Vulnerability analyst. The dialog says nothing of
    the other origins of a role, the groups of an external identity
    provider, which only external provisioning grants (Sentinel
    `docs/features/identity/identity-provisioning.md`, Status) and which
    Profile shows. The first checkbox takes the focus as the form shows.
  - Cancel and Save, a primary button, disabled until the profile arrives.

  Save closes the dialog without a request when the checkboxes show what the
  latest read of the profile says, such as after a read that shows a role
  that another administrator added meanwhile; otherwise it sends as `add`
  the roles checked that the user does not hold from an administrator, and
  as `remove` those unchecked that they do. When it removes a role, it first
  asks for confirmation, since a removal can end the user's access
  (`docs/behaviors.md`, Confirmation), for the change that Save found: "Remove
  the role Admin from Alice Smith?", or "Remove 2 roles from Alice Smith?",
  "Alice Smith loses what the role gives at once, and Sentinel unassigns
  Alice Smith from the Tickets in New, Analysis, and Analyzed that they can
  no longer be the assignee of.", or "what the roles give" for several,
  followed, for the roles that the same Save adds, by such as "Alice Smith
  gains Vulnerability analyst.", so that a change of role does not read as a
  loss alone; then Cancel, and Remove role, or Remove roles, a danger button
  (Sentinel `docs/features/identity/rbac.md`, Business Rule 10). Remove role
  closes the confirmation and sends that change; Cancel returns to the form,
  with the focus where it was. The dialog does not anticipate whether
  Sentinel lets the signed-in administrator remove their own Admin role:
  Sentinel decides (same document, Business Rule 1), and its refusal shows
  at the top of the form (States). With changed checkboxes, Cancel, Escape,
  and every navigation of the UI ask "Discard changes?" first, with "The
  roles of Alice Smith aren't changed.". While the change is in progress,
  the checkboxes are read-only.

- **Reset password…**: Reset User Password,
  `POST /api/v1/admin/users/{user}/password` (Sentinel
  `docs/features/identity/user-management.md`, Reset User Password; Sentinel
  `docs/features/identity/local-authentication.md`, Admin Password Reset), in
  a dialog whose content is a form alone, titled such as "Reset the password
  of Alice Smith", or "Reset your password" on the signed-in user's own page:
  - **New password**, the field of a new password (`docs/design-system.md`,
    Forms), which takes the focus as the dialog opens, described "16 to 128
    characters. Sentinel doesn't send it to Alice Smith: give it to them
    yourself.", since Sentinel tells the user nothing (Sentinel
    `docs/features/identity/user-management.md`, Security Considerations,
    Admin password reset has no out-of-band alert), or "16 to 128
    characters." on the user's own page; its show button is named "Show new
    password".
  - **Confirm new password**, the field of a new password too, whose show
    button is named "Show confirmed password", so that a typing error does
    not become the password that the administrator gives the user.
  - Cancel and Reset password, a primary button.

  The form asks for no current password: Sentinel takes the new password
  alone and states no other check of the administrator (same Sentinel
  document, Security Considerations, Admin password reset is audited).
  Before the confirmation, it checks the new password as the pinned OpenAPI
  document publishes it, counted by code point (Sentinel `docs/api-spec.md`,
  Published Input Constraints): "Enter a password." without one, and "Use 16
  to 128 characters." for a shorter or a longer one; and at Confirm new
  password "Enter the password again." without one, and "The passwords don't
  match." for another one. Since a reset cannot be undone, Reset password
  then asks for confirmation (`docs/behaviors.md`, Confirmation): "Reset the
  password of Alice Smith?", "The sessions of Alice Smith end at once, and
  their current password stops working. Their API keys keep working. This
  can't be undone."; for an inactive user, whose deactivation ended their
  sessions and revoked their API keys (Sentinel
  `docs/features/identity/user-service.md`, `deactivate_user()`), "The
  current password of Alice Smith stops working. Alice Smith is inactive, so
  the new one works once they're reactivated. This can't be undone."; or, on
  the user's own page, "Reset your password?", "Your sessions end at once,
  this one included: Sentinel then asks you to sign in again, with the new
  password. Your API keys keep working. This can't be undone." (Sentinel
  `docs/features/identity/local-authentication.md`, Security Considerations,
  Session invalidation on password change; Password reset does not revoke
  API keys); then Cancel, which returns to the form, with the focus where it
  was, and Reset password, a danger button, which closes the confirmation
  and sends the new password as typed. The outcome, "Password reset. The
  account's sessions have ended.", or "Password reset. It works once the
  account is reactivated." for an inactive user, shows in the message area.
  On the user's own page, Sentinel ends this session too, so a read after
  the reset receives a `401`, at once or within the delay that Sentinel
  bounds (Sentinel `docs/features/identity/authentication.md`, Frontend
  session behavior), and the UI then leads to Sign in, which says that the
  session has expired (`docs/behaviors.md`, Session State; Session
  Expiration Message), as the confirmation said; after the sign-in with the
  new password, it returns to the page (`docs/behaviors.md`, Return After
  Sign-in). The form also holds, hidden, the username of the user, so that a
  password manager keeps the new password under that user rather than
  under the signed-in user (`docs/design-system.md`, Forms). With text in a
  field, Cancel, Escape, and every navigation of the UI ask "Discard
  changes?" first, with "The password of Alice Smith isn't reset." or "Your
  password isn't reset.". While the change is in progress, the fields are
  read-only.
- **Unlock…**: Unlock User, `POST /api/v1/admin/users/{user}/unlock`
  (Sentinel `docs/features/identity/user-management.md`, Unlock User), which
  clears the count of failed sign-ins that locks an account. Since no action
  of the UI counts them again, it first asks for confirmation
  (`docs/behaviors.md`, Confirmation): "Unlock Alice Smith?", "Sentinel
  clears the failed sign-ins of Alice Smith, so that they can sign in again
  at once if those had locked the account. Sentinel doesn't tell whether it's
  locked. This can't be undone."; then Cancel and Unlock, a danger button.
  Sentinel does not tell whether the account is locked, and clears the count
  also when it is not, so the outcome says what it did without saying that
  the account was locked: "Account unlocked. If failed sign-ins had locked
  it, it can sign in again now.".
- **Deactivate…**: Deactivate User,
  `POST /api/v1/admin/users/{user}/deactivate` (Sentinel
  `docs/features/identity/user-management.md`, Deactivate User), after a
  confirmation, since a deactivation ends the user's access
  (`docs/behaviors.md`, Confirmation): "Deactivate Alice Smith?", with what
  Get Deactivation Impact,
  `GET /api/v1/admin/users/{user}/deactivation-impact`, returns, which the
  confirmation reads as it opens, and not again on its own while it stays
  open, except with Try again of its failure (same Sentinel document, Get
  Deactivation Impact): "Alice Smith can no longer sign in."; then "At once,
  Sentinel:" and a list of what it does, each count above zero, such as "ends
  2 sessions", "revokes 3 API keys", and "unassigns Alice Smith from 5
  Tickets in New, Analysis, and Analyzed", as the other actions of the page
  name those Tickets, followed by "Reactivating Alice Smith restores none of
  this." (Sentinel `docs/features/identity/user-service.md`,
  `reactivate_user()`); or, when every count is zero, "Sentinel finds no
  session to end, API key to revoke, or Ticket in New, Analysis, or Analyzed
  to unassign.". Since the focus is on Cancel by the time the impact arrives,
  the confirmation announces it (`docs/behaviors.md`, Accessibility,
  Announcements). The counts are what Sentinel observes as the confirmation
  opens: a deactivation also affects what is created afterwards. Whether the
  user is the last active administrator does not show: through the API it is
  always false, since the administrator who confirms is an active one and
  cannot deactivate themselves. Until the impact arrives, the loading
  indicator shows in its place, and its failure there, as the failure of a
  part (`docs/behaviors.md`, Where Errors Appear), with the message of an
  external user or of the signed-in user's own account (States); an impact
  that says that the user is already inactive shows, and announces, "Alice
  Smith is already inactive.", and the UI reads the user again. Then Cancel
  and Deactivate, a danger button, disabled until the impact arrives and for
  a user already inactive. Once the read after the deactivation arrives, the
  heading shows the user with the label Inactive, and Actions offers
  Reactivate.
- **Reactivate**: Reactivate User,
  `POST /api/v1/admin/users/{user}/reactivate` (Sentinel
  `docs/features/identity/user-management.md`, Reactivate User). Its
  outcome says what it does not restore: "Account reactivated. Its revoked
  API keys stay revoked, and its unassigned Tickets stay unassigned."
  (Sentinel `docs/features/identity/user-service.md`, `reactivate_user()`).

- **Create API key**, on the signed-in user's own page: Create API Key,
  `POST /api/v1/api-keys` (Sentinel
  `docs/features/identity/api-key-management.md`, Create API Key), in a
  dialog with a form (`docs/design-system.md`, Dialogs; Forms), titled
  "Create API key":
  - **Name**, required, which takes the focus as the dialog opens, described
    as "Letters, digits, dots, hyphens, and underscores, such as
    ci.production. Sentinel keeps it in lower case." Before sending, the form
    checks the name as Sentinel checks it, once trimmed and in lower case:
    "Enter a name." without one, and "Use 1 to 128 letters, digits, dots,
    hyphens, and underscores." for a longer name or another character
    (Sentinel `docs/features/identity/api-key-management.md`, API Key Name
    Rule). It sends the name as typed, which Sentinel normalizes.
  - **Expiration** (optional), a date and time field (`docs/behaviors.md`,
    Dates and Times, Input), whose calendar enables the days from today to the
    last day that a date field takes, since Sentinel states no latest
    expiration (same section; Sentinel
    `docs/features/identity/api-key-management.md`, Expiration), described
    such as "Without one, the key never expires. In your time zone, Central
    European Standard Time.", with the time zone of the browser, and, once
    complete, with the same instant in UTC. Before sending, it needs every
    part of a date and time, with the message of a field with only some of its
    parts (same section), an instant in the future, "Enter a date and time in
    the future.", and a day up to that last day, "Enter a date and time up to
    30 Dec 9999, 23:59.". It sends the instant in UTC, or `null` without one
    (Sentinel `docs/features/identity/api-key-management.md`, Expiration).
  - Cancel and Create API key, a primary button. With a name typed or an
    expiration changed, Cancel, Escape, and every navigation of the UI ask
    "Discard changes?" first, with "The API key that you entered isn't
    created." (`docs/behaviors.md`, Confirmation).

  Once Sentinel has created the key, the dialog shows it, titled "API key
  created", at most 400 px wide, as a dialog that only shows values
  (`docs/design-system.md`, Dialogs): "The key of ci.production. Copy it now
  and keep it safe: Sentinel shows it only this once.", in `fg-muted`; the
  key, in monospace, `text-14`, in a box on `surface-2` with a `border` line
  and a 6 px radius, which the user can select and copy and which breaks
  where it is longer than its line; Copy, a secondary button 40 px high with
  `copy`; and Close. Create API key leaves with the form, so the dialog takes
  the focus itself, and its text and the key are read first
  (`docs/behaviors.md`, Accessibility, Focus after an action). Copy puts the
  key on the clipboard and says "Copied." beside it, or, when the browser
  does not let it, "The key couldn't be copied. Select it and copy it
  yourself." in the style of a field error, which the dialog announces each
  time (`docs/behaviors.md`, Wording, Actions). Close and Escape close the
  dialog without a question, and so does every navigation that leaves the
  tab, a reload, and the closing of the page, since the key is no input that
  the user has not submitted (`docs/behaviors.md`, Confirmation): the key
  leaves the page with the dialog, the UI keeps it nowhere else, and
  Sentinel never returns it again (Sentinel
  `docs/features/identity/api-key-management.md`, Key Format and
  Visibility). The focus then returns to the Create API key that opened the
  dialog, or moves to the screen's heading when that was the one of the
  empty state, which the new key has replaced (`docs/behaviors.md`,
  Accessibility, Focus after an action). The table shows the new key once a
  read of the keys after the creation arrives, unless the status filter,
  the page, or the sorting of the URL leaves it out. A creation that ends
  after the user left the tab shows in the message area "API key
  ci.production created. Its key can't be shown again: revoke it and create
  another if you need it.", with a link to the user's API keys.
- **Revoke**, on the row of a key that is active or expired (Content), an icon
  button with `circle-x` named such as "Revoke API key ci.production", whose
  tooltip says "Revoke", asks for confirmation, since it cannot be undone
  (`docs/behaviors.md`, Confirmation): "Revoke API key ci.production?",
  "Scripts that use this key stop working at once. This can't be undone.", or,
  for an expired key, which no script can use any more, "No script can use this
  key any more, since it has expired. Once revoked, its name is free for a new
  key. This can't be undone.", Cancel, and Revoke API key, a danger button. It
  sends Revoke My API Key, `POST /api/v1/api-keys/{key_id}/revoke`, on the
  user's own page, and Revoke API Key,
  `POST /api/v1/admin/api-keys/{key_id}/revoke`, on the page of another user
  (Sentinel `docs/features/identity/api-key-management.md`, Revoke My API Key;
  Revoke API Key). Once Sentinel confirms it, the confirmation closes, and once
  a read of the keys after it arrives, the key shows as Revoked, without
  Revoke, and the tab announces "API key ci.production revoked."; when the
  status filter hides a revoked key, the outcome shows in the message area
  instead (`docs/behaviors.md`, Outcome of a Change). The focus then moves to
  the row of the key, or, when the filter hides it, to the Revoke of the row
  that takes its place, or to that row when it has none, or to Create API key,
  or to the screen's heading, when no row follows (`docs/behaviors.md`,
  Accessibility, Focus after an action).

After each change, whatever its outcome, the tab reads the keys again.

## States

The read of the user is the read of the page, without which it shows
nothing, and the tabs wait for it (`docs/behaviors.md`, Where
Errors Appear; Loading): a user who does not exist shows Not found, as every
`404` of the read of a screen does (`docs/behaviors.md`, Missing and
Inaccessible Records), and a later read of the user that fails, such as when
the tab returns to the foreground, shows its warning at the top of the panel
of the tab, or below the heading row on a page without tabs.

The read of the events of Activity has the loading, the announcements, the
empty states, the failures, and the focus of the read of the events of the
Audit log of a Ticket (`docs/screens/ticket.md`, States, Audit log), such as
"No events." for a user without events, without its reads of the Ticket,
of its actors, and of its first event: the events show, or their failure,
as soon as they arrive. The tab handles no error code specifically (Sentinel
`docs/features/tickets/ticket-audit-log.md`, List My Ticket Events).

The read of the complete profile of Profile is the read of a part: its
loading, its failure, and the warning of a later read that fails show in
the panel of the tab, and the rest of the page stays usable
(`docs/behaviors.md`, Where Errors Appear). A user without `manage_users`
sees there the refusal of Get User (Admin), "You don't have permission to do
this.", and the tab reads the profile again when a read of the signed-in
user changes `manage_users`, as API keys does. The tab handles no error code
specifically.

The read of the keys is the read of a part: its loading, its failure, and
the warning of a later read that fails show inside the frame of the table
and above it, and the rest of the page stays usable (`docs/behaviors.md`,
Where Errors Appear; `docs/design-system.md`, Tables). On the page of
another user, a user without `manage_users` sees there the refusal of List
All API Keys, "You don't have permission to do this.", and the tab reads the
keys again when a read of the signed-in user changes `manage_users`, so that
the new read replaces the refusal or the keys (`docs/behaviors.md`,
Loading).

The read of the events of Identity audit log has the loading, the
announcements, the failures, and the focus of the read of the events of
Activity, and the empty states "No events.", "No events match the filters.",
with Clear filters, and "There are no events on this page.", with "Go to the
first page" (`docs/behaviors.md`, Empty States). On the page of another
user, a user without `manage_users` sees the refusal of List Identity Audit
Events in place of the events, "You don't have permission to do this.", and
the tab reads the events again when a read of the signed-in user changes
`manage_users`, as API keys does. When Clear filters, the pagination, or
the action of an empty state leaves the page while it holds the focus, the
focus moves to the screen's heading (`docs/behaviors.md`, Accessibility,
Focus after an action). A creation or a revocation of an API key reads the
events again, since Sentinel records it as an identity event (Sentinel
`docs/features/identity/identity-audit-log.md`, Service Contract). The tab
handles no error code
specifically (Sentinel `docs/features/identity/identity-audit-log.md`, List
My Identity Audit Events; List Identity Audit Events).

Create API key handles these codes at its fields, which take the focus
(`docs/behaviors.md`, Where Errors Appear; Accessibility, Announcements):

| Status | Code | Field | Message |
|---|---|---|---|
| `422` | `AUTH_API_KEY_NAME_INVALID` | Name | "Use 1 to 128 letters, digits, dots, hyphens, and underscores." |
| `409` | `AUTH_API_KEY_NAME_CONFLICT` | Name | "Another API key of yours that isn't revoked has this name, also if it has expired. Choose another name, or revoke that key first." |
| `400` | `AUTH_API_KEY_INVALID_EXPIRY` | Expiration | "Enter a date and time in the future." |

A field error of a `VALIDATION_ERROR` shows at Name or Expiration by its
`loc`; every other failure shows at the top of the form, as a warning when
Sentinel did not confirm the change. A failure of Revoke shows at the top of
the confirmation, which stays open (`docs/behaviors.md`, Default
Presentation by Status).

Edit profile and Edit roles handle these codes (Sentinel
`docs/features/identity/user-management.md`, Update User (Admin); Set User
Roles) where the table states, those at the top of the form in the `danger`
tone, since Sentinel then changed nothing:

| Status | Code | Action | Where | Message |
|---|---|---|---|---|
| `409` | `USER_ALREADY_EXISTS` | Edit profile | Email, which takes the focus | "Another user has this email." |
| `409` | `USER_EXTERNAL_FIELD_READONLY` | Edit profile | Top of the form | "This user is external: their identity provider manages their email, their full name, and whether they're a bot account." |
| `409` | `USER_SELF_ROLE_REMOVAL` | Edit roles | Top of the form | "You can't remove your own Admin role while no other origin grants it to you. Another administrator can remove it." |

A field error of a `VALIDATION_ERROR` of Edit profile shows at Email or Full
name by its `loc`; every other failure of either shows at the top of the
form, which keeps the input, as a warning when Sentinel did not confirm the
change. A failure that ends after the user left the page shows in the
message area, naming the user, in the same words.

Reset password, Deactivate, and Reactivate handle these codes (Sentinel
`docs/features/identity/user-management.md`, Reset User Password; Deactivate
User; Get Deactivation Impact; Reactivate User) where the table states, in
the `danger` tone, since Sentinel then changed nothing:

| Status | Code | Action | Where | Message |
|---|---|---|---|---|
| `422` | `USER_PASSWORD_POLICY_VIOLATION` | Reset password | New password, which takes the focus | "Use 16 to 128 characters." |
| `409` | `USER_EXTERNAL_PASSWORD_FORBIDDEN` | Reset password | Top of the form | "This user is external: they sign in through their identity provider, so they have no password in Sentinel." |
| `409` | `USER_EXTERNAL_STATUS_READONLY` | Deactivate, its impact, and Reactivate | Top of the confirmation; in place of the impact; the message area | "This user is external: their identity provider decides whether they're active." |
| `409` | `USER_SELF_DEACTIVATION` | Deactivate and its impact | Top of the confirmation; in place of the impact | "You can't deactivate your own account. Another administrator can." |

A field error of a `VALIDATION_ERROR` of Reset password shows at New
password by its `loc`; every other failure shows at the top of the form,
which keeps the input, as a warning when Sentinel did not confirm the
change. A failure of Unlock or Deactivate shows at the top of its
confirmation, which stays open, and a failure of Reactivate in the message
area, each as a warning when Sentinel did not confirm the change
(`docs/behaviors.md`, Retries and Unconfirmed Changes). A failure that ends after the user left
the page shows in the message area, naming the user, in the same words.

## Cross-references

- `docs/screen-map.md` — Users and Frequent Tasks; Areas and Screens;
  Sidebar; Links Between Areas; Browser History; Contract URLs; Roles
- `docs/behaviors.md` — Session State; Return After Sign-in; Session
  Expiration Message; The Signed-in User; Errors; Links to Other Sites;
  Loading and Empty States; Dates and Times; Confirmations and Outcomes;
  Accessibility; Wording; Unknown Values; Invalid Search Parameters;
  Representation of a User
- `docs/design-system.md` — Labels; Icons by Need; Confidential Tickets;
  Detail Screens; Main Content; Buttons and Links; Lists; Tables; Timelines;
  Forms; Dialogs; Menus, Popovers, and Tooltips; Representation of a User;
  Avatar
- `docs/screens/ticket.md` — Audit log; States
- Sentinel `docs/features/identity/user-management.md` — Bot Accounts;
  Access Level Requirements; Get User; Get User (Admin); Update User (Admin);
  Set User Roles; Reset User Password; Deactivate User; Reactivate User; Get
  Deactivation Impact; Unlock User; Security Considerations
- Sentinel `docs/features/identity/user-service.md` — External User Data
  Ownership; `reactivate_user()`; `unlock_user()`
- Sentinel `docs/features/identity/local-authentication.md` — Admin Password
  Reset; Password validation; Account lockout; Security Considerations
- Sentinel `docs/features/identity/identity-provisioning.md` — Status
- Sentinel `docs/features/identity/authentication.md` — Get Current User;
  Frontend session behavior
- Sentinel `docs/features/identity/api-key-management.md` — Key Format and
  Visibility; API Key Name Rule; Expiration; Derived Status; Lifecycle and
  Retention; List My API Keys; Create API Key; Revoke My API Key; List All
  API Keys; Revoke API Key
- Sentinel `docs/features/tickets/ticket-audit-log.md` — List My Ticket
  Events
- Sentinel `docs/features/identity/identity-audit-log.md` — Actor Contract;
  IdentityAuditEventType Enum; detail JSONB Schema Contract; List Identity
  Audit Events; List My Identity Audit Events; Service Contract
- Sentinel `docs/features/identity/rbac.md` — Predefined Roles; Actor
  Identities; Business Rules; Assignment Eligibility Wire Format; Role Wire
  Format; Role Origins and Coexistence
- Sentinel `docs/api-spec.md` — User Identifier Resolution; User References
  in Responses; Partial Update Semantics; Published Input Constraints;
  Pagination; Nullable Sort Field Ordering; Query Parameter
  Length Limit; Inadmissible Characters in Request Input; Enum Filter
  Validation; Date Range Interpretation
- Sentinel `docs/conventions.md` — Username Format
