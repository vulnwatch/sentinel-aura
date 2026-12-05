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
Activity, its first tab, by day, so that they find what they did on a Ticket
that they no longer remember, such as yesterday, also once the Ticket is
resolved; and manages their API keys, with which their scripts and the
operators of a bot account use Sentinel's API; an administrator reviews and
revokes the API keys of every user on their pages (`docs/screen-map.md`, Users
and Frequent Tasks).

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
- Profile and Identity audit log, and the administration of a user, are not
  built yet: their tabs do not show, and a user who holds `manage_users`
  sees the page of another user as the table below states.

| Signed-in user | Their own page | The page of another user |
|---|---|---|
| Every user | Activity; API keys: listed, created, and revoked | The heading alone; the path of API keys shows the refusal |
| With `manage_users` | Activity; API keys: listed, created, and revoked | API keys: listed and revoked |

## Navigation

- Path: `/users/{username}` (`docs/screen-map.md`, Areas and Screens).
  Activity is at `/users/{username}/activity`, and API keys at
  `/users/{username}/api-keys`.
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
  | `kind` | One or more of `status`, `assignment`, `packages`, `cve`, `priority`, `confidentiality`, `references`, `text`, the kinds of the Audit log of a Ticket (`docs/screens/ticket.md`, Audit log) | Every kind |
  | `from`, `to` | A date, such as `2026-11-08`, from 1 Jan 1970 to the last day that a date takes (`docs/behaviors.md`, Dates and Times, Input); `from` not after `to` | No bound |
  | `page` | A whole number from 1 to 2147483647 (Sentinel `docs/api-spec.md`, Pagination) | The first page |

  The tab removes every other parameter and value, a parameter other than
  `kind` that the URL gives more than once, and a range whose start follows
  its end, keeps the kinds that it knows once each in the order of the table
  above, and removes `page=1`, all in place of the URL in the browser
  history, before it reads anything (`docs/behaviors.md`, Invalid Search
  Parameters). A search, a change of the filters, and a page are each an
  entry of the browser history (`docs/design-system.md`, Lists).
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
- The paths of Profile and Identity audit log, `/users/{username}/profile`
  and `/users/{username}/identity-audit-log`, show Not found, as a screen
  that is not built yet does.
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
assignment eligibility of the entry does not show. Until the user arrives,
the row shows the heading "User" alone, without the avatar or its place,
and keeps its height, so that the tabs do not move.

**Tabs**, named "User" for assistive technologies, 12 px below the heading
row: Activity and API keys, where each shows (Access). Which tabs show on the
signed-in user's own page is known before the user arrives, from the address,
which names the user by the username or the id of the signed-in user, so that
the tabs show at once (`docs/behaviors.md`, Loading). Without a tab to show,
the page has no row of tabs.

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
  Ticket that the user no longer sees (same section); then the search field,
  "Search events", which takes at most 500 characters and sends `search`,
  matched as in the Audit log of a Ticket against the values as Sentinel
  records them (`docs/screens/ticket.md`, Audit log); Filters; and Clear
  filters. Filters holds, in this order:
  - **Kind**, a group of checkboxes, the kinds of the Audit log of a Ticket
    with their icons, each of which sends its event types as `event_type`
    (`docs/screens/ticket.md`, Audit log).
  - **Period**, the date fields From and To (`docs/behaviors.md`, Dates and
    Times, Input), each with its calendar, which send `from_date` and
    `to_date` (Sentinel `docs/api-spec.md`, Date Range Interpretation). The
    fields take the days from 1 Jan 1970 to today, and are empty without a
    bound: Sentinel lists the events newest first only, so the tab does not
    read the first one. A date of the URL that the fields do not take, such
    as a day after today, applies and shows in its field as it is, without
    an error. A field with only some of its parts says so
    (`docs/behaviors.md`, Dates and Times, Input), a typed date outside the
    days that the field takes "Enter a date from 1 Jan 1970 to 5 Dec 2026.",
    with today as its last day, and a start after the end "This date is
    before the start." at To; none of them applies, and each goes as its
    field returns to the applied date when the focus leaves it
    (`docs/design-system.md`, Lists).
- **The events**, as a timeline of the signed-in user's own actions
  (`docs/design-system.md`, Timelines): grouped by day, each day a
  level-two heading, such as "Friday, 4 Dec 2026", and within a day by
  Ticket, each group a level-three heading with `ticket_id` as a link to the
  Ticket, `lock` when `is_confidential` is true (`docs/design-system.md`,
  Confidential Tickets), and `cve_id`, or nothing for a Ticket without a CVE.
  Both describe the Ticket as it is now, not when the event was recorded
  (same Sentinel section). Each event shows its time, the icon of its kind,
  or `circle-question-mark` for an event type that the pinned contract does
  not list, and the sentence of its type in the Audit log of a Ticket,
  without the actor and starting with its verb with a capital letter, such
  as "Set fictional-openssl · SLE-15-SP6 from Analysis to Affected" or
  "Assigned the Ticket to @asmith", followed by every comment that the
  sentence does not use (`docs/screens/ticket.md`, Audit log). The actor of
  each item, always the signed-in user, does not show. An event type that
  the pinned contract does not list shows its type as received, with its
  time and none of its values (`docs/behaviors.md`, Unknown Values).
- **Pagination**, below the timeline, when the events have more than one
  page, with the behavior of the pagination of the Audit log of a Ticket
  (`docs/screens/ticket.md`, Audit log).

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

## Actions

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

The read of the events of Activity is the read of a part, as in the Audit
log of a Ticket (`docs/screens/ticket.md`, States): the toolbar shows at
once, and the loading indicator in place of the events until they arrive.
Another search, filter, or page keeps the events shown, marked as being
updated, until the new ones arrive, and then announces what the timeline
shows, "12 events", "1–50 of 63 events", or the message of the empty state,
with the focus where it was (`docs/behaviors.md`, Loading; Accessibility,
Focus after a navigation). A user without events says "No events.", events
that do not match say "No events match the search." when only a search
applies and "No events match the filters." otherwise, with Clear filters,
and a page beyond the last says "There are no events on this page." with
"Go to the first page" (`docs/behaviors.md`, Empty States). The failure of
the read shows in place of the events, and that of a new read above them,
each with Try again where the failure offers it; the tab handles no error
code specifically (Sentinel `docs/features/tickets/ticket-audit-log.md`,
List My Ticket Events). When Clear filters, the pagination, or the action of
an empty state leaves the page while it holds the focus, the focus moves to
the screen's heading (`docs/behaviors.md`, Accessibility, Focus after an
action).

The read of the keys is the read of a part: its loading, its failure, and
the warning of a later read that fails show inside the frame of the table
and above it, and the rest of the page stays usable (`docs/behaviors.md`,
Where Errors Appear; `docs/design-system.md`, Tables). On the page of
another user, a user without `manage_users` sees there the refusal of List
All API Keys, "You don't have permission to do this.", and the tab reads the
keys again when a read of the signed-in user changes `manage_users`, so that
the new read replaces the refusal or the keys (`docs/behaviors.md`,
Loading).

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

## Cross-references

- `docs/screen-map.md` — Users and Frequent Tasks; Areas and Screens;
  Sidebar; Links Between Areas; Browser History; Contract URLs; Roles
- `docs/behaviors.md` — Errors; Links to Other Sites; Loading and Empty
  States; Dates and Times; Confirmations and Outcomes; Accessibility;
  Wording; Unknown Values; Invalid Search Parameters; Representation of a
  User
- `docs/design-system.md` — Labels; Icons by Need; Confidential Tickets;
  Detail Screens; Main Content; Lists; Tables; Timelines; Forms; Dialogs;
  Representation of a User; Avatar
- `docs/screens/ticket.md` — Audit log; States
- Sentinel `docs/features/identity/user-management.md` — Access Level
  Requirements; Get User
- Sentinel `docs/features/identity/authentication.md` — Get Current User
- Sentinel `docs/features/identity/api-key-management.md` — Key Format and
  Visibility; API Key Name Rule; Expiration; Derived Status; Lifecycle and
  Retention; List My API Keys; Create API Key; Revoke My API Key; List All
  API Keys; Revoke API Key
- Sentinel `docs/features/tickets/ticket-audit-log.md` — List My Ticket
  Events
- Sentinel `docs/api-spec.md` — User Identifier Resolution; User References
  in Responses; Pagination; Nullable Sort Field Ordering; Query Parameter
  Length Limit; Inadmissible Characters in Request Input; Date Range
  Interpretation
- Sentinel `docs/conventions.md` — Username Format
