# Cross-Cutting Behaviors

This document defines the behaviors that every screen of Sentinel Aura shares:
the session, the preferences of the browser, the presentation of errors and of
unknown values, the links to other sites, the loading and empty states, dates
and times, confirmations and the outcome of changes, accessibility, wording,
and the representation of a user. It is a foundation document
(`docs/conventions.md`, Foundation Documents): every screen follows it, and a
screen that needs to depart from one of its behaviors changes this document
first. A screen document records only what its screen adds, such as the error
codes that it handles specifically (`docs/conventions.md`, Screen Documents).
The architecture belongs to `docs/architecture.md`, the users, screen map, and
roles to `docs/screen-map.md`, and the visual presentation of these behaviors
to `docs/design-system.md`; backend behavior, the API contract, and the
obligations that the contract places on clients belong to Sentinel
(`README.md`, Specification Boundary).

Every rule taken from Sentinel is summarized next to the Sentinel section that
states it, and that section remains authoritative (`docs/conventions.md`,
Sentinel Cross-references). Open Decisions lists the behaviors of this
document that do not take effect yet.

## Contents

- [Session](#session)
  - [Session State](#session-state)
  - [Return After Sign-in](#return-after-sign-in)
  - [Session Expiration Message](#session-expiration-message)
  - [The Signed-in User](#the-signed-in-user)
  - [Sign-out](#sign-out)
- [Preferences](#preferences)
- [Errors](#errors)
  - [Where Errors Appear](#where-errors-appear)
  - [Default Presentation by Status](#default-presentation-by-status)
  - [Missing and Inaccessible Records](#missing-and-inaccessible-records)
  - [Invalid Search Parameters](#invalid-search-parameters)
  - [Retries and Unconfirmed Changes](#retries-and-unconfirmed-changes)
- [Unknown Values](#unknown-values)
- [Links to Other Sites](#links-to-other-sites)
- [Loading and Empty States](#loading-and-empty-states)
  - [Loading](#loading)
  - [Empty States](#empty-states)
  - [Absent Values](#absent-values)
- [Dates and Times](#dates-and-times)
  - [Display](#display)
  - [Input](#input)
  - [Deadlines](#deadlines)
- [Confirmations and Outcomes](#confirmations-and-outcomes)
  - [Confirmation](#confirmation)
  - [Outcome of a Change](#outcome-of-a-change)
- [Accessibility](#accessibility)
- [Wording](#wording)
  - [Domain Terms](#domain-terms)
  - [Actions](#actions)
  - [Style](#style)
- [Representation of a User](#representation-of-a-user)
- [Open Decisions](#open-decisions)

## Session

### Session State

- The UI cannot read the session cookie, so it learns the state of the
  session only from the API's responses (`docs/architecture.md`, Session
  Cookie).
- When the UI loads in a tab, it reads the signed-in user (Sentinel
  `docs/features/identity/authentication.md`, Get Current User) before it
  shows any screen, and shows only a loading indicator until the response
  arrives. A successful response shows the screen of the URL. A `401` leads
  to Sign in when the path requires a session (`docs/screen-map.md`, Contract
  URLs), and shows the screen of the URL otherwise. Any other failure shows
  its error in place of the screen (Errors) and does not lead to Sign in: it
  does not tell whether a session exists. That error offers Try again whatever
  the failure, not the link to the landing, because no screen, the landing
  included, shows without the read.
- A `401` response to any request other than sign-in and sign-out (Sentinel
  `docs/features/identity/local-authentication.md`, Login; Sentinel
  `docs/features/identity/authentication.md`, Logout) means that the browser
  has no valid session: Sentinel answers an absent, expired, and invalidated
  session alike (Sentinel `docs/features/identity/authentication.md`,
  Frontend session behavior; Sentinel `docs/api-spec.md`, Global Responses).
  The UI then discards all the data that it read from the API, so that the
  next user of the browser cannot see it, and leads to Sign in. On a path that
  requires no session, Sign in or `/auth/callback`, a `401` discards nothing
  and leads nowhere. While a sign-out is in progress, a `401` ends the session
  as the sign-out does, without the message of an expired session
  (Sign-out).
- A navigation that the session forces, to Sign in or to the landing of
  another user (The Signed-in User), asks nothing and discards the input not
  yet submitted.
- Each tab learns of a sign-out in another tab from its own next response,
  and of a sign-in in another tab from its next read of the signed-in user
  (The Signed-in User).

### Return After Sign-in

- When the UI leads from a screen to Sign in, as it loads or after a `401`, it
  saves the URL of that screen, its path, search, and fragment, in the tab's
  session storage, where it survives a reload of Sign in. Opening Sign in
  directly saves nothing, and neither does a sign-out, nor a `401` while a
  sign-out is in progress (Sign-out).
- Sign in is shown only without a session. Whenever it learns that a session
  exists, after its own sign-in, as it loads, or from a read of the signed-in
  user (The Signed-in User), it reads and removes the saved URL. It opens that
  URL only when it is a path of the UI's origin other than `/api`, a path
  under `/api/`, Sign in, or `/auth/callback`. Any other value, such as one
  that resolves to another origin, counts as absent, and the UI opens the
  landing instead (`docs/screen-map.md`, Landing). The navigations to and
  from Sign in follow `docs/screen-map.md` (Browser History).
- A script of the API's documentation page can write the saved value, which
  is therefore untrusted (`docs/architecture.md`, Same Origin). The check
  keeps a planted value from leading the user out of the UI after a genuine
  sign-in; a value that the UI saved itself always passes it.

### Session Expiration Message

- Sign in tells the user that their session has expired only when the
  browser had a session before, never on a first visit.
- Neither the cookie, which no script can read, nor the `401`, which is the
  same whatever its cause, shows whether the browser had a session (Sentinel
  `docs/features/identity/authentication.md`, Frontend session behavior), so
  the UI records it: it keeps in the origin's local storage a record that this
  browser has a session when it reads the signed-in user successfully, and
  removes the record when the user signs out (Sign-out). The record holds no
  data read from the API. Local storage is shared by the tabs of the browser
  and kept across restarts, like the cookie, so a sign-out in one tab removes
  the record for all of them.
- When the UI leads to Sign in and the record exists, Sign in shows the
  information "Your session has expired. Sign in again."; otherwise it shows
  none.
- The record is untrusted like every value of the origin's storage
  (`docs/architecture.md`, Same Origin): a planted or removed record only
  shows or hides this message.

### The Signed-in User

- The UI reads the signed-in user when it loads, when the tab returns to the
  foreground after being hidden, and after every `403` response except
  `403 AUTH_CROSS_ORIGIN_REJECTED` (Default Presentation by Status). Sentinel
  applies a change of a user's roles from the user's next request (Sentinel
  `docs/features/identity/rbac.md`, Permission Checking), so these reads keep
  current the elements that depend on the capabilities and on the assignment
  eligibility of the user (`docs/screen-map.md`, Roles; Capabilities of the
  Signed-in User). An open dialog, an open popover of a field
  (`docs/design-system.md`, Detail Screens), an open menu, or the open
  popover of a name with the actions of its record (`docs/design-system.md`,
  Menus, Popovers, and Tooltips) is the exception: it keeps offering the
  actions that it offered as it opened, until it closes, so that the error
  of a change that Sentinel refuses, such as a `403` after the user lost a
  role, stays in a dialog or the popover of a field (Where Errors Appear),
  and so that a menu or the popover of a name keeps the item whose change is
  in progress; it offers them anew as it opens again. The pencil or the
  button that opens such a popover or menu stays as it was while it is open
  and while its change is in progress.
  While the error of a read of the signed-in user shows in place of the
  screen (Session State), it is read again only with Try again, as a screen's
  read whose error shows in place of content is (Loading).
- A later read that fails other than with a `401` changes nothing: the tab
  keeps the user that it shows, without a message.
- When a read returns a user other than the one that the tab shows, for
  example after another account signed in in another tab, the UI discards all
  the data that it read from the API and opens the landing of that user.

### Sign-out

- The account menu offers Sign out (`docs/screen-map.md`, Sidebar). It asks
  for no confirmation of its own; with input not yet submitted on the screen,
  it first asks to discard it (Confirmation). It then sends Sentinel's logout,
  which ends the session of this browser only: the user's sessions in other
  browsers continue (Sentinel `docs/features/identity/authentication.md`,
  Logout; Concurrent sessions).
- On `204`, or on `401`, which means that no valid session remained, the UI
  removes the session record (Session Expiration Message), discards all the
  data that it read from the API, and opens Sign in without a message and
  without a saved URL. A `401` of another request while the sign-out is in
  progress, which tells that no valid session remains, ends the session in
  the same way at once, whatever the outcome of the sign-out (Session
  State).
- On any other outcome, such as a network failure or a `5xx`, the user stays
  signed in: the screen stays as it was and shows the message of the status
  (Default Presentation by Status).

## Preferences

- The UI keeps two preferences of the browser: the theme, System, Light, or
  Dark, which the account menu sets, and whether the sidebar is expanded or
  collapsed, which its own button sets (`docs/screen-map.md`, Sidebar). By
  default the theme is System and the sidebar is expanded.
- System follows the color scheme that the browser reports, usually the one of
  the desktop, and changes with it; Light and Dark keep their theme
  (`docs/design-system.md`, Themes). Every screen, Sign in included, shows in
  the chosen theme from its first paint, never briefly in the other one. The
  one exception is the blank page that the browser draws before the UI's
  script that applies the theme has run: it shows in the color scheme that
  the browser reports, so it can differ from Light or Dark for a moment while
  the browser downloads that script, as on the first load after a release
  that changes it. The script is a file of the UI's origin, not inline in the
  page, because the Content Security Policy is not relaxed for it
  (`docs/architecture.md`, Security Headers).
- The preference of the sidebar applies only where the window is wide enough
  for the expanded sidebar beside the content; in a narrower window the
  sidebar is always collapsed (`docs/screen-map.md`, Sidebar).
- A preference belongs to the browser, not to the account: the API keeps no
  preference of the UI, so a user finds the defaults in another browser. The
  UI keeps the preferences in the origin's local storage, which the tabs of the
  browser share and which lasts across restarts and sign-out, because they
  hold no data read from the API. A change applies at once in every open tab.
- A stored preference is untrusted like every value of the origin's storage
  (`docs/architecture.md`, Same Origin): a value other than those listed here
  counts as the default, so a planted value changes only how the UI looks.

## Errors

This presentation applies to every failure that a screen does not handle
specifically; its screen document lists the codes that it does
(`docs/conventions.md`, Error Codes and Messages). The UI decides by the HTTP
status and Sentinel's `code`, never by `detail` (Sentinel `docs/api-spec.md`,
Response Format), and shows no text of an error response, so that every
message follows Wording.

### Where Errors Appear

| Failure | Where it appears |
|---|---|
| A read without which the screen shows nothing, such as the record of a detail screen or the list of a list screen | In place of the content of the screen, under a heading that names the error |
| A read of one part of a screen, such as a section or a tab | In place of that part; the rest of the screen stays usable |
| A read of other data for what the screen shows, such as another page, filter, sort, or view of a list | In place of the data; the screen keeps its heading and controls |
| A read that only adds marks to data that another read shows, such as the tracks of a package tree that wait for the signed-in user | Next to that data, which stays shown and usable: a message that says what couldn't be shown, followed by the message of its status, which goes while the read is sent again. Once a read of them has succeeded, a later read of them that fails keeps its marks, as a new read of the same data does, but its message names them, such as "The tracks that wait for you couldn't be updated.", so that it is not read as a failure of the data that they mark; a `403` or `404` removes them as for the first read |
| A read that only gives a field its initial value or its limits, such as the first day of a period | Nowhere: the field stays usable without them, with its widest limits, and takes them once a later read of them succeeds; after a read of them has succeeded, a later read that fails keeps them |
| A new read of the same data that the screen shows, such as when the tab returns to the foreground | Next to that data, which stays shown: "This couldn't be updated." followed by the message of its status, which goes while the data is read again and returns if that read fails too; a `403` or `404` replaces the data as for the first read, because the user may no longer see it |
| A change submitted from a form, a dialog, or the popover of a field (`docs/design-system.md`, Detail Screens) | In the form, the dialog, or the popover, which keeps the input: each field error at its field, and every other error in a message at the top of the form or of the popover |
| Any other change, and the change of a popover that a change of layout closed while it was in progress (`docs/design-system.md`, Detail Screens) | In the message area (Outcome of a Change) |

- An error in place of the content of a screen or of a part, and the message
  next to data that stays shown, offer an action that tries again after a
  network failure, a `429`, a `5xx`, or a successful response that the UI
  cannot read. In place of the content of a screen, every other error links
  to the landing instead, with "Go to the start page", except the error of
  the read of the signed-in user as the UI loads, which offers Try again
  whatever the failure (Session State).
- A count, such as the count of a view or of the attention summary, has no
  room for a message or an action: when a read of it fails, even after it
  showed a number, it shows as not available, read as "Not available", and
  the screen's next read of its data tries it again (Loading). The number on
  the My packages entry of the sidebar, which shows only above zero
  (`docs/screen-map.md`, Sidebar), is the exception: it shows nothing until a
  read of it succeeds, and then keeps the number of its last successful read
  when a later read fails, because a mark of the failure would show on every
  screen to every user, most of whom have no such work, and no number would
  tell a maintainer that no work waits. My packages shows the error of its own
  read.
- A form checks before sending the constraints that the pinned contract
  declares for its fields, such as a required value or a maximum length, and
  states the constraint at the field; a length counts the characters as
  Sentinel counts them, by code point. A field error of a `VALIDATION_ERROR`
  response is matched to its field by its `loc` (`docs/conventions.md`, Error
  Codes and Messages) and says "This value isn't valid."; one that matches no
  field is an error of the form, or of the popover of a field
  (`docs/design-system.md`, Detail Screens).

### Default Presentation by Status

| Status | Message |
|---|---|
| No response: a network failure | "Sentinel can't be reached. Check your connection and try again." |
| `400`, and every `4xx` that no other row names | "Sentinel didn't accept this request." |
| `401` | No message: the session has ended (Session State) |
| `403` | "You don't have permission to do this.", or in place of the content of a screen "You don't have permission to view this page." The UI also reads the signed-in user again (The Signed-in User) |
| `404` | Missing and Inaccessible Records |
| `409` | "This can't be done in the current state, which may have changed. Check it and try again." |
| `422` | The field errors of a `VALIDATION_ERROR` of a form, or of the popover of a field, as Where Errors Appear states; every other `422`, and a `VALIDATION_ERROR` of a request that neither sent, as `400` |
| `429` | "Sentinel is receiving too many requests right now. Try again later." A rejection by a proxy in front of Sentinel that limits the rate of requests, such as a `429`, has no `code` (Sentinel `docs/api-spec.md`, Rate Limiting) |
| `500`, and a successful response that the UI cannot read | "Something went wrong in Sentinel. Try again, and if it happens again, report it with the reference below.", or, for a response without a request identifier, "Something went wrong in Sentinel. Try again, and if it happens again, report it." |
| `502`, `503`, `504`, and every other `5xx` | "Sentinel isn't available right now. Try again later." |

- In place of the content of a screen, the heading is "No access" for a
  `403`, "Not found" for a `404`, and "This page couldn't be loaded" for every
  other failure, followed by the message of its status.
- An error response gets the row of its status whatever its body, with a
  `code` or without one, such as a response of a proxy that Sentinel did not
  produce (Sentinel `docs/api-spec.md`, Response Format). A status or `code`
  that the contract of the pinned version does not list for the operation
  also gets the row of its status (Sentinel `docs/api-spec.md`, Client
  Tolerance of Non-Breaking Changes).
- `403 AUTH_CROSS_ORIGIN_REJECTED`, which only a change can receive, reports
  a fault in how the UI is served, not a missing permission
  (`docs/architecture.md`, Cross-Origin Requests): it gets the message of
  `500`.
- Every `5xx` response, every response with the message of `500`, and every
  successful response that the UI cannot read also shows "Reference:"
  followed by the request identifier that the response carries, when it
  carries one, as text that the user can select and copy, so that a report
  names the request (Sentinel `docs/api-spec.md`, Request Tracing). A
  response without one, such as a response of a proxy in front of Sentinel,
  shows no reference (above).
- A failure of the UI itself, such as an error while it shows data, replaces
  the content of the screen under the heading "Something went wrong", with
  "This page couldn't be shown. Reload the page to try again." and "Reload
  page", which reloads it.

### Missing and Inaccessible Records

- Sentinel answers a Ticket or a CVE that does not exist and one that the
  user cannot see with the same not-found response (Sentinel
  `docs/api-spec.md`, Anti-Enumeration Boundary), and the UI never tells them
  apart (`docs/screen-map.md`, Roles). It presents every `404` of a record in
  the same way, whatever the record.
- These show the same page, with the heading "Not found", the text "This page
  doesn't exist, or you don't have access to it.", and the link to the
  landing, "Go to the start page":
  a `404` of the read of a screen; the address of a CVE that does not exist,
  that the user cannot see, or that has no Ticket; a path that matches no
  screen; a path whose identifier does not have the form that the contract
  declares, such as a run identifier that is not a UUID, for which the UI
  sends no request; and `/auth/callback` while it is reserved
  (`docs/screen-map.md`, Contract URLs).
- A `404` of a change, of the read of a part of a screen, or of a read of
  other data for what the screen shows (Where Errors Appear), such as one on a
  record that was deleted or became inaccessible in the meantime, shows "This
  no longer exists, or you no longer have access to it."

### Invalid Search Parameters

A search parameter of a screen's URL that the screen does not accept, such as
a page below 1 or an unknown sort, is dropped: the screen uses its default for
it and removes it from the URL (`docs/screen-map.md`, Browser History). The UI
sends no request with it, so the user never sees the API's validation error.
A Ticket list URL with a view that the user is not shown is such a case
(`docs/screen-map.md`, Ticket List Views). A value that the screen accepts in
another form than its own, such as a search term with surrounding whitespace
or the values of a filter in another order, is replaced in the URL by the
form that the screen uses, and a parameter that names the screen's default,
such as the first page, is removed, so that the same state always gives the
same parameters and values, in whatever order the URL lists them.

### Retries and Unconfirmed Changes

- A read that fails with a network failure or a `5xx` is sent again
  automatically, up to two more times, before its error shows; the screen
  shows that it is loading meanwhile. A read that fails otherwise is not sent
  again.
- A change is never sent again automatically. A change of Sentinel's data
  that fails with a network failure or a `5xx` has an unknown outcome: it may
  have taken effect, as an unconfirmed task publication may (Sentinel
  `docs/api-spec.md`, Infrastructure Dependency Errors (HTTP 503)). In place
  of the message of its status, it shows "Sentinel didn't confirm this change.
  It may have taken effect: check before trying again.", with the reference.
  Sign-in and sign-out show the message of their status, because repeating
  them is harmless.

## Unknown Values

A later Sentinel release within the supported Sentinel versions can return a
value of a response enum that the contract of the pinned version does not
list, and the UI tolerates it (Sentinel `docs/api-spec.md`, Response Enums;
Client Tolerance of Non-Breaking Changes; `docs/conventions.md`, Data Read
from the API):

- the value shows as received, as text, in the neutral appearance of
  `docs/design-system.md` (Values), without the label, icon, or color of a
  known value; it is also its accessible name. A role of a user, which shows
  as a label, shows as a label as received too (`docs/design-system.md`,
  Representation of a User, Roles). The status of a source of a CVE and the
  state of a request, which show their mark alone, are the exception: an
  unknown status or state shows the mark of an unknown value, and assistive
  technologies read the value as received, which, for a request, the tooltip
  of its link also shows (`docs/design-system.md`, Other Values);
- a record whose kind is an unknown value, such as an audit event of an
  unknown type or a CVSS assessment of an unknown version, shows its kind as
  received and the fields whose meaning does not depend on the kind, such as
  its time and actor, and omits the others;
- an action that a screen offers according to the value, such as a status
  transition, is not offered for an unknown value; the API decides every
  request anyway; and
- filters offer only the values that the pinned contract lists.

## Links to Other Sites

Responses of the API carry addresses of other sites, such as those of a
Ticket's references, IBS requests, and pull requests, of a CVE's KEV catalog
entry and external advisories, and of the packages and repositories of its
affected versions. Sentinel accepts a reference only as an `http` or `https`
URL and composes the links of the IBS requests and of the pull requests
itself, but passes the other addresses on as its sources wrote them, so such
a value need not be a web address (Sentinel
`docs/features/tickets/ticket-references.md`, URL Normalization; Sentinel
`docs/features/packages/ibs-submission-tracking.md`, List Submission
Requests; List Release Requests; Sentinel
`docs/features/packages/git-track-release-detection.md`, List Pull Requests;
Sentinel `docs/features/tickets/tickets.md`, Shared Sub-Schemas; Sentinel
`docs/features/tickets/cve-tracking.md`, Get CVE Affected Versions). The UI
applies one rule to every address that the API returns, whatever Sentinel
guarantees for its field:

- **Only a web address becomes a link.** An address becomes a link only when
  it is an absolute URL whose scheme is `http` or `https`, whatever its
  letter case, without a user name or password. For any other value, such as
  a Package URL (`pkg:`) or a value whose scheme is `javascript`, `file`, or
  that of a desktop application, the text of the link shows as received,
  without a link, so that the user cannot follow a value that runs code in
  the UI or starts another application. The screen document decides that
  text: the address itself, or another value, such as the identifier of an
  advisory.
- **The address as parsed.** A link leads to the address as the browser
  parses it for that check and, where its text is the address, shows that
  form, which writes every host in ASCII. So a link cannot show one host and
  lead to another, such as a host that imitates `suse.com` with letters of
  another script.
- **Without an address.** An address that is `null`, omitted, empty, or made
  of whitespace only gives no link either: the text of the link shows without
  one, and where the screen shows the address itself, it is an absent value
  (Absent Values).
- **No address in a text.** The UI turns no address inside a text into a
  link, such as one in a CVE description or in the title of a reference.
- **Composed addresses.** A screen document can define an address of another
  site that the UI composes from a value of the API, with its fixed origin,
  such as the page of a CVE on NVD from its CVE ID, and so can the foundation
  document of a part of the UI that has no screen document, such as the
  release of a version in About Sentinel (`docs/screen-map.md`, Sidebar),
  which the UI also composes from its own version, or the form of a report
  of a problem, which it composes from both versions. Such a link follows
  this section as an address that the API returns does.
- **Fixed addresses.** A foundation document can state a fixed address of
  another site, such as that of Guides (`docs/screen-map.md`, Sidebar). A
  link to it follows this section as an address that the API returns does.
- **The same tab.** A link opens in the same tab, as the browser opens a
  link: back returns to the screen, whose state is in its URL
  (`docs/screen-map.md`, Browser History), and the browser's own commands open
  the link in another tab. Following it leaves the page: the browser's own
  prompt asks before input not yet submitted is lost (Confirmation), and a
  change still in progress shows no outcome, so the data that the screen
  reads when the user returns shows whether it took effect. The other site
  does not learn the URL of the screen from which the user came, because the
  UI's responses tell the browser not to send it (`docs/architecture.md`,
  Security Headers).
- **Marked.** A link whose address lies on an origin other than the UI's, a
  link to another site, ends with an icon that shows that it leaves Sentinel
  (`docs/design-system.md`, Buttons and Links), and its accessible name is
  its text, followed by what its pattern adds, such as the state of a request
  (`docs/design-system.md`, Other Values), and then by "(another site)".
- **The UI's own origin.** The UI does not interpret an address that the API
  returns: the browser loads it as a new page, also when it lies on the UI's
  own origin, such as a reference to a Ticket of this UI. Such a link leads to
  Sentinel, so it has no mark.

## Loading and Empty States

### Loading

- A screen shows the sidebar, its heading, and its controls, such as tabs and
  filters, at once. Only a part that waits for data shows a loading
  indicator, and only once the data has taken longer than 300 milliseconds, so
  that a fast response shows none; a count that waits shows nothing until it
  arrives.
- When a screen reads other data for what it shows, such as another page,
  filter, sort, or view of a list, it keeps showing the previous data, marked
  as being updated once the new data has taken longer than 300 milliseconds,
  until the new data arrives; if the read fails, its error replaces the data
  (Where Errors Appear). Data that stays shown after a read of it failed is
  marked in the same way while it is read again.
- A screen reads its data again when the tab returns to the foreground after
  being hidden, after a change, and when an operation that it follows ends
  (Outcome of a Change), and at intervals only where its screen document says
  so, such as while a fetcher run is in progress. A screen's read whose error
  shows in place of content, because it failed before it showed any data, is
  not read again when the tab returns: its error stays until Try again, where
  the error offers it, or until the screen opens again (Where Errors Appear).
  What a popover reads as it opens, such as the details of a CNA, or what
  the preview of a user reads as it shows (Representation of a User), is not
  read again while it stays open, even when the tab returns to the foreground
  meanwhile (`docs/design-system.md`, Menus, Popovers, and Tooltips), except
  after a change of the popover of a field that fails at its field, such as for
  a user who can no longer be chosen, which shows that the read is out of date
  (Outcome of a Change). Nor is a read whose result Sentinel states depends
  only on what the read sends, such as the Base score of a CVSS vector
  (Sentinel `docs/features/tickets/cvss-scoring.md`, Calculate CVSS Base
  Score): the screen reads it once for each input.
- A read at intervals is not sent while the tab is hidden, since the screen
  reads its data again when the tab returns. Once a read at intervals has
  failed, its error shows as Where Errors Appear states, and no further read
  at intervals is sent until a read of the same data succeeds, such as after
  Try again or when the tab returns to the foreground, so that a lasting
  failure does not show and announce its message again at every interval.
- A screen whose read itself depends on a capability of the signed-in user,
  such as the API keys of another user on the page of a user, which only a
  user who holds `manage_users` can list (`docs/screen-map.md`, Areas and
  Screens), also reads its data again when a read of the signed-in user
  changes that capability (The Signed-in User), and the new read replaces
  the error of the earlier one, such as the `403` of a read that needed the
  capability that the user lost.
- A change in progress marks the control that started it as busy, and that
  control cannot start the change again until it ends; the rest of the screen
  stays usable, and a form keeps its input. A dialog cannot be closed while
  its change is in progress, nor can the popover of a field, except by a
  change of layout (`docs/design-system.md`, Detail Screens), nor a menu, or
  the popover of a name, whose item started the change
  (`docs/design-system.md`, Menus, Popovers, and Tooltips). Leaving the
  screen does not cancel a change (Outcome of a Change).

### Empty States

- A list or a view without records says what is absent, such as "No Tickets
  in this view.", and offers the action that creates such a record to a user
  who can take it (`docs/screen-map.md`, Roles).
- A list whose records do not match the user's filters or search says so,
  such as "No Tickets in this view match the filters.", and offers an action
  that clears them.
- A page beyond the last page of a list that has records to show, which
  Sentinel answers with no records (Sentinel `docs/api-spec.md`, Pagination),
  says so, such as "There are no Tickets on this page.", and links to the
  first page. A list with no record to show, because it has none or none
  matches its view, filters, or search, says so on every page, as the two
  rules above state.
- A part of a screen without items, such as the references of a Ticket that
  has none, shows a short line in their place, such as "No references.".
- An empty state keeps the controls that led to it, such as tabs, filters,
  the search, and the counts of the views (`docs/screen-map.md`, Ticket List
  Views).

### Absent Values

A field without a value, `null` or omitted, shows a dash, which assistive
technologies read as "Not set". A screen document can name the absence
precisely, such as "Unassigned" for a Ticket without an assignee, and the
screen then shows that word instead. The deadline badge (Deadlines) and the
actor of a recorded action (Representation of a User) are exceptions.

## Dates and Times

### Display

- A date and time, which the API sends in UTC, shows in the time zone of the
  browser (Sentinel `docs/conventions.md`, Timestamps & Timezones), as
  `9 Oct 2026, 14:05`: the day without a leading zero, the English
  abbreviation of the month, the year, and the time on the 24-hour clock. A
  screen document adds the seconds where they matter, as `14:05:09`. The time
  zone is not shown, except in the description of a field of a date and time
  (Input).
- A date without a time, such as the end of support of a Product, shows as
  `9 Oct 2026`, as the API returns it, without a conversion between time
  zones.
- Records grouped by the day of their date, such as the events of a timeline
  (`docs/design-system.md`, Timelines), show the day once, as the heading of
  its group, preceded by the English name of the day of the week, as
  `Friday, 9 Oct 2026`, and each record its time alone, as `14:05`. The day
  of the week helps a user find a day that they remember by it, such as
  last Tuesday, where "Yesterday" would be a relative time (below).
- Times are absolute, never relative such as "3 hours ago": deadlines, audit
  logs, and fetcher runs are compared and shared, and a relative time is wrong
  in a screenshot or a report read later. The days that remain to a deadline
  are the only relative value (Deadlines).
- A duration shows its two largest units that are not zero, among `h`, `min`,
  and `s`, such as `1 h 5 min` or `42 s`, and `< 1 s` below a second.

### Input

- A date field shows the day, the month, and the year in this order, and a
  time field the 24-hour clock, both in the time zone of the browser.
- A field of a date and time shows the date and then the time, as one field.
  Its description names the time zone of the browser for the date entered,
  such as "In your time zone, Central European Standard Time.", and, once
  the date and the time are complete, the same instant in UTC, such as "In
  your time zone, Central European Standard Time: 25 Nov 2026, 13:00 UTC.":
  the parties that agree on an instant, such as the Coordinated Release Date
  of an embargo, often state it in UTC, while the UI shows every date and
  time in the time zone of the browser (Display), so that the user can check
  that the instant entered is the one agreed.
- A date field also offers a calendar. A click anywhere on the field, the
  button at its end, which Tab reaches after the parts of the date, or
  Alt+Down Arrow opens it on the month of the field's date, or without one
  on the current month; when the calendar enables no day of that month, on
  the nearest month in which it enables one. The calendar disables the days
  that the field does not take, and those that its pattern or its screen
  states, such as the days beyond the other end of a range
  (`docs/design-system.md`, Lists). The focus moves to the day of the
  field's date, or without one to today, or, when that day is disabled, to
  the nearest day that the calendar enables; the button to the previous or
  the next month that becomes disabled while it holds the focus hands the
  focus to the days. Choosing a day sets the date and closes the calendar;
  in a field of a date and time, it keeps the time of a complete date and
  time, or otherwise sets 00:00, which the field shows. Escape, or a click
  outside the calendar, closes it without a change;
  a click on the field that closes it does not open it again. Each way the
  focus returns where it was in the field, such as the part that the user
  clicked to open the calendar, so that the user can still type the date;
  from the keyboard, Tab reaches each part of it without opening the
  calendar.
- No date field takes a day after 30 Dec 9999, and no search parameter of
  a date does, such as the end of a period: it is the day before the last
  instant that Sentinel represents, 31 Dec 9999 in UTC, so that every time
  of the day is an instant that Sentinel accepts in every time zone of a
  browser (Sentinel `docs/api-spec.md`, Date Range Interpretation). A screen
  document states only the limits of its own, such as the first day of a
  period or a date in the future. A date field with only some of its parts
  sends nothing and says "Enter the day, the month, and the year.", and a
  field of a date and time "Enter the day, the month, the year, and the
  time." (`docs/design-system.md`, Forms).
- A date that the user enters as a filter covers that whole day in the time
  zone of the browser: the URL keeps the date, and the UI sends the first and
  the last instant of that day converted to UTC (Sentinel `docs/api-spec.md`,
  Date Range Interpretation). A date and time that the user enters is sent
  converted to UTC (Sentinel `docs/conventions.md`, Timestamps & Timezones).

### Deadlines

A screen that shows the deadline of a Ticket, such as the Ticket list in its
rows and the Ticket screen in its heading row, shows it as a badge with the
name of the deadline and the days that remain to it. The deadline depends on
the current phase of the Ticket, the earliest phase of its remediation that
is not completed, among the phases that Sentinel observes (Sentinel
`docs/features/tickets/ticket-deadlines.md`, Ticket Current Phase):

| Current phase | Badge |
|---|---|
| `triage` | "Triage" and the triage due date, `triage_due_at` |
| `submission` | "Submission" and the submission due date, `submission_due_at` |
| `um` | "UM" and the UM due date, `um_due_at` |
| `qa` | "QA" and the QA due date, `qa_due_at`, which is the final release deadline (same document, Deadline Window) |
| `null`, with due dates | "Release" and the final release deadline, `release_due_at` |
| `done`; `null` without due dates | No badge |
| A value that the pinned contract does not list | The value as received, without days (Unknown Values) |

- A current phase of `null` with due dates belongs to a Ticket in status
  Analyzed that has no open phase that Sentinel observes but a track whose
  later phases it cannot observe, such as an Analyzed Ticket without a CVE
  (same document, Rules; Observability of Later Phases). The Ticket is not
  Resolved, but its milestones do not show whether that track still has work
  in a later phase, so its badge shows the final release deadline, which
  still applies. A `null` without due dates means that no SLA applies,
  as for an Ignored or Duplicated Ticket (same document, Null Due Dates), and
  `done` that no phase remains, as for a Resolved Ticket. Where a screen has
  no badge to show, the place stays empty.
- The badge shows the name of the deadline, Triage, Submission, UM, QA, or
  Release, then the number of whole days that remain, followed by `d`, such
  as `Submission 3d`, and `0d` in the last day. Once the date is past, it
  shows the number of days begun since, as a negative number, such as
  `UM -2d`. A day is 24 hours, counted from the time of the date, not a
  calendar day: the last day is the 24 hours before the date, and the
  days do not depend on the time zone of the browser.
- The badge is red once the date is past, which Sentinel defines as a date
  before the current instant (same document, Evaluation Instant); yellow in
  the last day, while it shows `0d`; and green otherwise. The same days thus
  show in the same color in every row, whatever the phase and the severity
  of the Ticket, so that the rows compare at a glance; a color that depended
  on the length of the phase, which ranges in the SLA window from 3 days for
  the triage or the UM phase of a Critical Ticket to 90 days for the
  submission phase of a Low one, would show the same days in green in one
  row and in yellow in another. In the SLA window, a phase that becomes
  current on time starts in green, because no phase is shorter than 3 days
  (same document, SLA Tier; Phase Shares; Formula). The due dates of a
  Ticket with a Coordinated Release Date divide the window up to that date
  instead, so a phase can be shorter than a day and consecutive phases can
  share a due date (same document, Deadline Window; Coordinated Release
  Window): a phase that becomes current on time can start in yellow, and a
  phase can be past due as soon as it is current, such as every phase of a
  Ticket whose Coordinated Release Date equals its creation time.
- The color never carries the meaning alone: a yellow badge shows `0d`, and
  a red one a negative number and an icon, and the accessible name of the
  badge states the deadline, such as "Triage due in 3 days", "UM due in less
  than a day", "QA overdue by 2 days", or "Release overdue by 2 days".
- The badge compares the date with the browser's clock when the screen shows
  its data; like the deadlines, it is informational (same document,
  Informational Only).
- Every track of a Ticket has the due dates of the Ticket, from the SLA,
  which Sentinel applies to every Product, or from the Coordinated Release
  Date of the Ticket (same document, SLA Tier; Ticket and Track Dates), so
  the badge of a phase is red exactly when Sentinel reports the current
  phase as past due, and the Ticket counts in the overdue count of that
  phase in the attention summary (`docs/screen-map.md`, Attention Summary),
  as long as the browser's clock agrees with Sentinel's. A Release badge is
  the exception: its Ticket has no current phase, and Sentinel never reports
  a phase that it cannot observe as past due, so the Ticket counts in no
  overdue count, even when the badge is red (Sentinel
  `docs/features/tickets/ticket-deadlines.md`, Observability of Later
  Phases).
- The package tree of a Ticket shows no badge on its tracks. A track carries
  the due dates of its Ticket and a current phase of its own (same document,
  Ticket and Track Dates; Track Milestones): its pipeline shows its current
  phase and whether it is past due, and Phases the state and the due date of
  each phase (`docs/design-system.md`, Track Milestones), while the badge of
  the Ticket names the deadline of the current phase of the Ticket. A track
  ahead of that phase, such as an Affected track of a Ticket in Analysis,
  whose badge names Triage, shows its days only in Phases.
- Another due date that Sentinel returns with the status of its milestone,
  that of a phase of a track, that of a maintainer's workbench item, and that
  of the current phase of a Ticket (`current_phase_milestone`), shows as a
  date (Display), next to the state of the milestone: "Done" for `done`, "Not
  applicable" for `not_applicable`, and "Not observed" for `null` while the
  record has due dates, which says that Sentinel does not observe the phase;
  for `pending` and `overdue`, the days of the badge in words, as its
  accessible name states them, such as "Due in 3 days", "Due in less than a
  day", or "Overdue by 2 days" (Sentinel
  `docs/features/tickets/ticket-deadlines.md`, Track Milestones; Ticket
  Current Phase). Without due dates, no SLA applies and no state shows (same
  document, Null Due Dates). A due date without a status, such as one of
  another phase of a Ticket, shows its date alone, and its screen document
  states how it shows. An `overdue` state is marked as a past deadline is,
  with the icon, and a value that the pinned contract does not list shows as
  received (Unknown Values).
- The word "Pending" names the delivery status of a track, which can show
  beside its milestones (Sentinel `docs/features/packages/package-model.md`,
  Axis 3: Delivery and Release Observation). So a milestone that is
  `pending` is not named "Pending", since it is unrelated to that status
  (Sentinel `docs/features/tickets/ticket-deadlines.md`, Track Milestones),
  and the label of a track that waits for the signed-in user's submission
  says "Needs your action" (`docs/screen-map.md`, Areas and Screens),
  although My packages lists the same tracks as the user's pending work.

## Confirmations and Outcomes

### Confirmation

An action asks for confirmation in a dialog before it sends its request when
it:

- cannot be undone in the UI, such as revoking an API key, resetting a user's
  password, deleting a reference, or making a confidential Ticket
  non-confidential, which discloses it to every user;
- ends another person's access to Sentinel or to a record, such as
  deactivating a user, removing a role, or revoking an access grant, or
  changes the operation of a fetcher, such as disabling it; or
- discards input that the user has not submitted, such as leaving a form or
  closing a dialog with changes, or with a user chosen in a combobox of users
  and not yet submitted; a term typed in the search or a filter of a list and
  not applied, or in a combobox without a choice, is not such input, and is
  dropped without a question, and neither are the username and the password
  of Sign in. A combobox whose value is the text typed, which it only helps to
  find, such as the name of a package (`docs/design-system.md`, Forms), holds
  such input while its field holds text other than whitespace that the user
  typed or chose.

Every other action asks for no confirmation, routine Ticket work included,
such as assigning a Ticket or changing its priority: another action reverses
it. Neither does creating a record, whose screen opens with it (Outcome of a
Change), although no action deletes some records, such as a Ticket, nor
removes what the user gave a new record, such as the CVE of a new Ticket,
and a Ticket created without confidentiality is visible to every user at
once: the user asked for the record as they entered it, and a Ticket created
by mistake is ignored. A change can be undone in the UI when any user can
undo it there: one that the acting user cannot reverse, because reversing it
needs a capability that they lack, asks for no confirmation when another
user can reverse it, and neither does one that takes more than one action to
reverse. The navigations that the session forces ask nothing (Session
State), and
neither does a screen that removes from its URL, in place of the URL, a
search parameter that it does not accept, also one that it stops accepting
while it is open, as after a read, which keeps the screen, its dialog, and
the input (Invalid Search Parameters). In a
form, the confirmation comes when the form sends its request, such as when
Save removes a role. The screen document states which of its actions ask for
confirmation (`docs/conventions.md`, Screen Documents).

A confirmation dialog:

- asks with its title for the action and its object, such as "Revoke API key
  ci-runner?";
- states the consequence, such as "Scripts that use this key stop working at
  once. This can't be undone.";
- offers a button named after the action, such as "Revoke API key", and
  "Cancel"; and
- asks before discarding input "Discard changes?", with "Discard" and "Keep
  editing", when the form or the dialog closes and before every navigation of
  the UI while it holds the input, such as back and forward, also one that
  stays on the screen, such as another filter or anchor: Keep editing keeps
  the screen, the dialog, the input, and the URL, and Discard drops the
  input, closes the dialog, and lets the navigation go on. Closing or
  reloading the page, following a link that the browser loads (Links to
  Other Sites), or going back or forward to a page that the browser loads,
  with changed input, leaves the question to the browser's own prompt.

While a change of a form or a dialog is in progress, all of its input counts
as submitted, that of another tab of the dialog included
(`docs/design-system.md`, Dialogs): a navigation asks nothing and goes on, and
so does the change, and closing or reloading the page shows no prompt for it
(Links to Other Sites). A navigation that leaves the screen, or the tab of a
detail screen that holds the dialog, takes the dialog away, and the outcome
of the change shows where the user is (Loading; Outcome of a Change); one that
stays there leaves the dialog open, which shows the outcome as after any
change, in the state that the screen then shows, such as its new filters.

### Outcome of a Change

- The UI shows a change only after the API confirms it. After every change,
  whatever its outcome, the UI reads again the data that the change affects
  (`docs/conventions.md`, Data Read from the API).
- A result that shows where the user acted, such as an edited value, needs no
  message; it is announced, such as "Priority changed to P2." (Accessibility).
  A screen that shows the result once the read after the change arrives
  announces it then. When that read fails, the result does not show where
  the user acted, since the screen keeps the data that it showed before or
  the failure replaces it (Where Errors Appear), so the outcome shows as a
  message instead, as for any other successful change, in the message area,
  or at the top of an open dialog that holds the data, as a dialog that
  stays open after its change shows it (below).
- A change that creates a record with a screen of its own opens that screen,
  which shows the result.
- Any other successful change shows a short message that says what happened,
  such as "API key revoked.".
- Messages appear in one message area, which every screen shares and which
  floats over the content at the bottom of the window, so that a message that
  appears or goes moves nothing of the screen (`docs/design-system.md`, Main
  Content). The outcome of a change that ends after the user left its screen
  appears on the screen that the user is on, and names the record that it
  concerns, with a link to it, such as "SNTL-42: Priority changed to P2.".
  A dialog that stays open after its change, for a further change of the same
  kind, shows the outcome at its top instead, as a message that is announced
  and stays until the dialog closes (`docs/design-system.md`, Dialogs).
- A message of the message area goes when the user dismisses it or opens
  another screen. A `success` or an `info` message (`docs/design-system.md`,
  Messages) also goes on its own, 10 seconds after it appears, since it
  confirms what the user did, or tells what the screen then shows, such as
  "API key revoked.", whose key leaves its list, or "Refetch started.", whose
  sources then show their fetch pending. Every other message stays until the
  user dismisses it, so that no message that the user may need later goes
  before they have read it (WCAG 2.2, 2.2.1 Timing Adjustable): a `warning`
  or a `danger` message; the outcome of a change that ended while the user
  was on another screen or tab than the one where they made it; the outcome
  of a change that shows as a message because the read after it failed
  (above); and a message that its screen document states stays, since the
  screen does not show its result.
- The countdown of a message waits while a pointer that hovers, such as a
  mouse, not a touch, is over the message area, while the focus is in it,
  while the tab is hidden, and while a popover, a menu, or a dialog, such as
  the sidebar opened over the content, keeps the area out of reach
  (`docs/design-system.md`, Main Content). It goes on from where it stopped
  once none of these holds.
- An operation that Sentinel accepts with `202` has started, not finished:
  its message says so, such as "Refetch started.", and links to the screen
  that shows its progress, when one does.
- A screen that follows an operation in progress by reading it again (Loading;
  `docs/design-system.md`, Other Values), such as the pending fetch of a
  source of a CVE or a fetcher run, shows what a read returns in place of the
  progress once the read no longer shows the operation in progress, whoever
  started it, without a message. The screen announces what the read shows,
  such as "NVD: Failure.", or that it shows no new result where the operation
  ended without one, such as "NVD: no new result." (Accessibility,
  Announcements); one announcement states every operation that one read
  shows ended, in the order of the screen. The screen then reads its data
  again (Loading). A read announces nothing of an operation that no earlier
  read of the screen showed in progress: the first read after the screen
  opens announces nothing, also where the screen shows the data of an
  earlier visit until that read arrives.
- A change that fails follows Errors.

## Accessibility

Every screen meets WCAG 2.2 at levels A and AA in the supported browsers
(`docs/architecture.md`, Supported Browsers). Its requirements are the
normative text of WCAG 2.2 for those levels, its success criteria with the
definitions of their terms and its conformance requirements, and the
failures that W3C documents for a criterion; the Understanding documents and
the techniques, sufficient or advisory, require nothing more.

Beyond those levels, the UI prefers the default behavior of React Aria
Components, from which its interactive elements are built
(`docs/architecture.md`, Components and Styling), and the simplest solution.
Where neither WCAG nor a rule of the foundation documents or of the screen's
document decides how the UI behaves, such as where the focus goes, which keys
operate an element, or what is announced, an element keeps the behavior that
its React Aria component has by default, without an option that changes it,
and where React Aria decides nothing, the screen takes the behavior that is
simplest to build and test among those that meet these levels. A document
that records such a default, as a screen document records what was built,
adds no rule.

A rule stricter than those levels, or one that departs from React Aria's
default behavior, is added to a foundation or screen document only where its
benefit justifies its cost in code and tests: the document states with the
rule what it lets users do that the behavior without it does not. A change
that extends such a rule to more elements, or revises it, states its benefit
too. A default of React Aria that fails a success criterion of those levels
is not kept: its correction, in a document or in the shared component that
wraps the React Aria component, names the criterion and does no more than the
criterion requires.

Lint and axe-core check only part of WCAG (`docs/architecture.md`, Static
Checks and Tests), so every screen also meets these requirements, which they
cannot check, and some of which go beyond WCAG:

- **Keyboard.** Every function works with the keyboard alone, in an order that
  follows the reading order, and the focus is never trapped. The focus is
  always visible, and no fixed element, such as the sidebar, the compact
  heading of a detail screen, or the message area, hides entirely the
  element that takes it (2.1.1 Keyboard; 2.1.2 No Keyboard Trap; 2.4.3
  Focus Order; 2.4.7 Focus Visible; 2.4.11 Focus Not Obscured (Minimum);
  `docs/design-system.md`, Main Content; Detail Screens). A message that
  appears over the element that has the focus leaves it there, so that the
  message moves nothing, and F6 reaches the message. The message area,
  which comes last in the order of the page, is reached at once: while it
  holds a message, F6 and Shift+F6 move the focus from anywhere else in the
  page to its newest message, which takes the focus itself, so that
  assistive technologies read it, and from which Tab reaches its link and
  its Dismiss, then those of the older messages. From within the area, F6
  and Shift+F6 return the focus to the element that had it before it
  entered the area, or to the screen's heading when that element is gone or
  no element had it. While a popover, a menu, or a dialog, such as the
  sidebar opened over the content, keeps the area out of reach, and while
  the area holds no message, F6 and Shift+F6 keep the browser's own use,
  such as moving to its address bar.
- **Structure.** On every screen with a sidebar (`docs/screen-map.md`,
  Sidebar), the first element that takes the focus is a link that skips to
  the main content; a screen in the column of the Sign In Page has no block
  to skip (`docs/design-system.md`, Main Content). Every screen has its main
  content as a landmark, every screen with a sidebar also its navigation, and
  every screen one level-one heading that names it (2.4.1 Bypass Blocks; 1.3.1
  Info and Relationships).
- **Page title.** The title of the page is the screen's heading followed by
  "– Sentinel", such as "SNTL-42 – Sentinel", "Tickets – Sentinel", or "Not
  found – Sentinel" (2.4.2 Page Titled).
- **Focus after a navigation.** When the screen changes, the focus moves to
  its level-one heading. The first screen that the page shows as it loads
  leaves the focus where the browser starts it, at the top of the page, also
  when the UI leads to it at once from the URL that the page loaded, such as
  to Sign in without a session (Session State). A heading that depends on the
  screen's data names the kind of screen, such as "Fetcher run", until the
  data arrives, then takes the name from the data without moving the focus,
  or the name of the error when the read fails. A change of the state that a
  screen keeps in its URL, such as its view, filters, sorting, or page,
  leaves the focus where it was and announces the number of results.
- **Focus after an action.** An element that a change removes, such as a
  deleted row, leaves once a read after the change no longer shows it, and a
  read can remove an element without an action of the user. When the element
  that has the focus leaves the page, whatever the cause, the focus moves
  then, so that a user who moved it meanwhile keeps it, and goes:
  - in a table or a menu, where React Aria moves it: in a table, to the same
    cell of the row that follows the row that left, or to the first control
    of that cell, or to that of the row before it when none follows, or to
    the table itself, with its focus ring, when no row is left and the table
    stays; in a menu, to the menu itself, with its focus ring, when the item
    that held it leaves. A control that leaves a row that stays gives the
    focus to its row where React Aria's table moves it nowhere (2.4.3 Focus
    Order, and the failure F85 that W3C documents for it: after an action of
    a menu or a dialog removes the control that opened it, the focus goes to
    the element before or after that control, or to another logical place);
  - in a list of records whose items a change or a read removes, such as the
    access grants of a Ticket or its package tree, where React Aria decides
    nothing: to the first element of the list after the element that left,
    and after the record that left with it, if any, that is still on the
    page, or otherwise to the last such element before it. A keyboard user
    goes on from the place of the record that left rather than from the top
    of the screen: an element next to it, which F85 names before another
    logical place after an action of a menu or a dialog;
  - otherwise to the dialog that holds it, inside an open dialog, which
    keeps the rest of the page out of reach, and elsewhere to the screen's
    heading, which names the screen, so that a keyboard or screen reader
    user goes on from a known place rather than from the page itself, where
    browsers differ: so when a read replaces what the screen shows, such as
    a `403` after the tab returns to the foreground (Where Errors Appear),
    when a change of layout moves the section that held it
    (`docs/design-system.md`, Detail Screens), and when a table or a list
    leaves with its last element, as where a part then shows its short line
    without the table (`docs/design-system.md`, Tables).

  When the read after a change fails, the element stays, and so does the
  focus, unless the failure replaces what holds the focus, as a `403` or a
  `404` can (Where Errors Appear). Dismiss of a message, which leaves the
  rest of the screen as it is, is the exception: a press of the pointer on
  it does not move the focus to it, and when a message goes while the focus
  is in it, other than as another screen opens, the focus moves to the
  Dismiss of the message that takes its place, the next newer one, or the
  next older one where it was the newest, and after the last message to the
  element that had the focus before it entered the message area, or to the
  screen's heading when that element is gone or no element had it.
- **Dialogs.** A dialog takes the focus when it opens: its first field that
  is not disabled, such as the checkbox that disables the field before it
  (`docs/design-system.md`, Forms), or in a confirmation the button that
  keeps things as they are, Cancel or Keep editing; a dialog without a field or
  a button, such as the explanation of a priority (`docs/design-system.md`,
  Priority), takes the focus itself, and so do the popover that a name opens
  with the details of its record, before its actions (`docs/design-system.md`,
  Menus, Popovers, and Tooltips), and a dialog that shows records or values
  without a field, whose only button closes it, such as the access grants of
  a Ticket for a user who cannot change them or About Sentinel
  (`docs/screen-map.md`, Sidebar), so that they are read first. Escape
  closes it, and the focus then returns to the element that opened it. When
  that element is gone, the focus goes where React Aria returns it, such as
  to the same cell of another row of a table, or, where React Aria
  leaves no element with it, as Focus after an action states for that
  element, as if it had left the page with the focus, and where that leaves
  no element with it either, as for an element of a row of a table that
  left while the table did not hold the focus, to the dialog that stays
  open, if any, or to the screen's heading (2.4.3 Focus Order; the failure
  F85, Focus after an action). So does a popover or a menu whose button is
  gone as it closes.
- **Announcements.** A message that appears without a navigation, such as the
  outcome of a change or the error of an action, is announced without moving
  the focus, and so is the end of an operation that a screen follows, once a
  read shows it (Outcome of a Change; 4.1.3 Status Messages). So is what
  appears outside an open dialog, popover, or menu, which keeps the rest of
  the page out of reach while it is open, such as a message, the failure of
  a read of a part, or what a list shows after a change of a filter; each is
  announced once, not again by the overlay. Nothing that the preview of a
  user shows is announced (Representation of a User). When a change
  submitted from a form, a dialog, or the popover of a field
  (`docs/design-system.md`, Detail Screens) fails, or the checks of a form
  stop it before it sends its request (Where Errors Appear), each error
  shows where Where Errors Appear puts it, in text (3.3.1 Error
  Identification), and is announced, while the focus stays where it was,
  such as on the action, which is operable again once it is no longer busy,
  or in a field after Enter in it or on a radio button (4.1.3 Status
  Messages). When the failure removes the element that holds the focus,
  such as a confirmation that closes so that its form shows the error, the
  focus goes as Dialogs and Focus after an action state. The message at the
  top is announced with its reference, as the message area announces a
  message, and the errors of the fields each after the label of its field,
  in the order of the form, such as "Title: Enter at most 256 characters.",
  so that a user who does not see the form learns which field to correct,
  which an error alone, such as "This value isn't valid.", does not say.
  Each submission that fails announces the errors that it shows, also the
  same errors as the submission before, so that a user who submits again
  learns that it failed again. A check that a form leaves to the browser,
  which its screen document names, such as the empty fields of Sign in
  (`docs/screens/sign-in.md`), keeps React Aria's default instead: the
  browser stops the submission, and the focus moves to the first field that
  fails such a check, which assistive technologies read with its error, not
  announced as well; when that field holds the focus already, as after Enter
  in it, it is not read again, so its error is announced as above.
- **Reflow and text size.** Screens work at a width of 320 CSS pixels without
  scrolling in two directions, except data tables, which scroll within
  themselves, and text enlarged to 200 % loses no content or function (1.4.4
  Resize Text; 1.4.10 Reflow).
- **Color.** No information is conveyed by color alone, such as a status, a
  deadline, or the state of a user (1.4.1 Use of Color).
- **Sign in.** The username and password fields state their purpose to the
  browser and accept pasting and password managers, and signing in needs no
  other test (1.3.5 Identify Input Purpose; 3.3.8 Accessible Authentication
  (Minimum)).

## Wording

### Domain Terms

- The UI names domain concepts with Sentinel's terms, as its specifications
  write them, capitalization included, such as Ticket, CVE, Product,
  codestream, and track (Sentinel `docs/conventions.md`, Terminology, and the
  owning feature specifications). This document adopts them by reference and
  lists none. For example, a Ticket status is active or inactive, never open
  or closed (Sentinel `docs/conventions.md`, Ticket Status Category
  Terminology), and a user is local or external (same document, External
  Identity / SSO Terminology).
- A value of the contract shows as the name that Sentinel's specifications
  give it, in sentence case, such as `analyzed` as "Analyzed" (Sentinel
  `docs/features/tickets/tickets.md`, Statuses) or `vulnerability_analyst` as
  "Vulnerability analyst". An unknown value shows as received (Unknown
  Values).

### Actions

- **Sign in** and **Sign out** name the start and the end of a session: the
  screen, its button, and the entry of the account menu. The path of Sign in
  stays `/login` (`docs/screen-map.md`, Contract URLs).
- An action that performs an operation that Sentinel names takes that name,
  such as Ignore, Reopen, Refetch, Grant access, Revoke access, Unlock,
  Deactivate, Reactivate, Exclude, and Restore.
- The other actions use these verbs for these needs, and name any other need
  with a verb that says what the action does:

| Verb | Use |
|---|---|
| Create | Make a new record, such as a Ticket, a local user, or an API key |
| Add | Attach an item to a record, such as a package or a reference to a Ticket |
| Edit | Open existing values for change |
| Save | Submit changed values |
| Cancel | Leave an edit or a dialog without a change |
| Close | Leave a dialog that shows a result, such as a new API key |
| Delete | Remove a record for good, such as a reference |
| Remove | Take an item out of a set that the user edits, such as a role from a user's roles, or a value out of a field, such as the Coordinated Release Date of a Ticket |
| Discard, Keep editing | Drop input not yet submitted, or keep it |
| Try again | Repeat a read that failed |
| Reload page | Load the whole page again after a failure of the UI itself (Default Presentation by Status) |
| Clear filters | Remove the filters of a list, in the popover of its filters, or its filters and its search, in the empty state of a list whose records do not match them (`docs/design-system.md`, Lists) |
| Copy | Put a value on the clipboard, such as a new API key |
| Dismiss | Remove a message from the message area |

### Style

- Text is in US English, as the documents of both repositories are, whatever
  the language of the browser. So are the names, descriptions, and
  announcements that only assistive technologies read, those that React Aria
  adds included, and the UI is laid out and operated from left to right, as
  English is.
- Headings, labels, buttons, and menu entries use sentence case: only the
  first word, names, and the domain terms that Sentinel capitalizes start with
  a capital letter.
- A button or menu entry that performs an action names it with a verb and,
  where the screen offers it for several objects, its object, such as "Revoke
  API key"; never "OK", "Yes", or "Submit". One that opens a screen, a page,
  or a set of choices, or that selects a choice, names what it opens or
  selects, such as Overview, Next, Filters, or Dark.
- A menu entry whose action waits for a dialog, which asks for its input or
  its confirmation, ends with an ellipsis, "…", such as "Ignore…" or "Make
  non-confidential…", so that the menus of a screen tell such entries from
  those that act at once. An entry that acts at once, or that opens what it
  names, has none, and neither has a button, that of the dialog that
  performs the action included.
- A message states what happened and, when the user can do something about
  it, what to do. It blames no one and holds no technical detail except the
  reference of an error (Default Presentation by Status), and it uses
  contractions, such as "can't".
- A count uses the singular or the plural, such as "1 Ticket" and "2
  Tickets", and groups thousands with commas, such as "1,250".
- The sidebar and the page titles name the product Sentinel. Sentinel Aura is
  the name of this user interface, which the UI shows only next to its
  version.

## Representation of a User

Every screen shows a user in the same way, from the fields that every user
representation of the API carries, a user reference, a directory entry, the
complete profile and its manager, and the signed-in user alike: `id`,
`username`, `full_name`, `active`, `bot`, and `avatar_url` (Sentinel
`docs/features/identity/user-management.md`, Bot Accounts; Sentinel
`docs/api-spec.md`, User References in Responses).

- **Display name.** `full_name`, or `username` when `full_name` is `null` or
  blank: Sentinel returns `full_name` as stored and leaves the fallback to the
  presentation (Sentinel `docs/features/identity/user-management.md`, Get
  User).
- **Avatar.** A person's profile picture, the picture whose URL Sentinel
  returns as `avatar_url`, such as the one that the person uploaded to Slack,
  so that people recognize one another at a glance; or else the generated
  avatar, an image that the UI generates from the user's `id`, which never
  changes. A person's avatar is round (`docs/design-system.md`, Avatar).
  `avatar_url` is a URI reference, which the UI resolves against the URL of
  the response that carries it; the UI neither parses it nor derives another
  URL from it (Sentinel `docs/features/identity/user-avatars.md`, Avatar URL).
  The generated avatar shows when `avatar_url` is `null` or does not resolve,
  and in place of a profile picture that fails to load, which Sentinel's
  contract treats like `null`. Each place that shows the avatar loads the
  picture as it shows it, and one whose picture failed keeps the generated
  avatar until that place shows the avatar anew, such as when its screen opens
  again, or until `avatar_url` changes. While the picture loads and when it
  fails, the avatar keeps its place and size, so that nothing around it moves
  (`docs/design-system.md`, Profile Picture). The browser loads the picture
  from the host that serves it, which receives no URL of the UI's screens
  (`docs/architecture.md`, Security Headers).
- **Full form.** The avatar followed by the display name. The avatar is hidden
  from assistive technologies, because the name identifies the user. Where
  users must be told apart exactly, such as in a user picker, the access
  grants of a Ticket, the page of a user, or the screens of Administration,
  the username follows the display name, as `@` and the username, such as
  `@jdoe`, before the labels; the account menu, the options of a field of
  users, such as a user picker, and the heading of the page of a user show it
  on a line of its own, below the name and its labels, and the preview of a
  user on a line of its own between the name and the labels
  (`docs/design-system.md`, Account Menu; Forms; Representation of a User). In
  these places it shows also when it is the display name, so that it is always
  found in the same place and never taken for a name.
- **Compact form.** The avatar alone, in a link, a button, or another
  interactive element without room for the name. The display name is its
  accessible name and shows in a tooltip on hover and on keyboard focus, or,
  where the avatar links to the user's page, in the preview of the user,
  which takes the place of the tooltip (Preview of a user). A group of users,
  such as the participants of a Ticket, shows its users in the compact form
  too, every user shown, so that many fit in a narrow place
  (`docs/design-system.md`, Representation of a User). Every other place
  shows the full form, or the name form where it applies.
- **Name form.** The full form without the avatar and the username: the
  display name and the labels. It shows a user who is a detail of another
  value, such as who set a priority override in the explanation of the
  priority (`docs/design-system.md`, Priority) or who granted an access grant
  of a Ticket, where an avatar would weigh more than the text around it, and
  the username, also where the user of the value shows it. The avatar is
  hidden from
  assistive technologies in the full form, so the name form reads the same,
  and its labels still show the state of the user (Accessibility). A user in
  the name form neither is a link nor shows a preview: it is a detail of a
  value, often within the popover that explains the value, such as the
  explanation of a priority, which holds no control.
- **Preview of a user.** A user whom a screen shows as a detail of another
  record, in the full or the compact form, such as the assignee of a Ticket,
  the actor of a recorded action, a maintainer of a package, or a
  participant or an access grant of a Ticket, is a link to the user's page,
  User (`docs/screen-map.md`, Areas and Screens), which a click, a tap, or
  Enter follows, as the identifier of a record that has a screen of its own
  is. The representation as a whole is the link, the avatar where it shows,
  the name, the username, and the labels together, so that its accessible
  name is the display name followed by the username where it shows and by
  the labels. While the pointer rests on the link, or the keyboard focus
  stays on it, and after a long press on a touch screen, which shows it in
  place of following the link, a preview of the user shows beside it, so
  that a reader learns who the user is without leaving the screen: the
  avatar, the display name, the username, the labels, and, from the user's
  directory entry, their roles (Roles; Sentinel
  `docs/features/identity/user-management.md`, Get User). It holds no
  control, no email, and no action: the page shows the rest. On a touch
  screen, assistive technologies read with the link, as its description,
  "Long press to open preview". The preview sends its read only as it
  shows, never while the pointer merely passes over the link
  (`docs/design-system.md`, Representation of a User, for when it shows and
  closes). As it shows, it shows what the representation holds, and the
  roles once the read of the entry arrives; when that read fails, it says
  "The roles aren't available." in their place, and its next showing sends
  the read again. The preview keeps the rest of the page in reach and takes
  the focus only after a long press, so that assistive technologies on a
  touch screen read it; nothing in it is announced, since it adds nothing
  that the name of the link and the user's page do not offer. Escape
  closes it, wherever the focus is, and does nothing else: it moves no
  focus, except from the preview back to the link, and closes no popover or
  dialog that holds the link, such as the maintainers of a package or the
  access grants of a Ticket, and no field reacts to it. A click or a tap
  outside it while it shows closes it too, but no popover or dialog that
  holds the link. Once closed, it shows again only when the pointer or the
  focus comes back to the link (WCAG 2.2, 1.4.13 Content on Hover or Focus).
  `docs/design-system.md` (Representation of a User) defines how the link
  and the preview look.
- **Roles.** A place that shows the roles of a user, such as the preview of
  a user or the page of a user, shows them in the order in which Sentinel
  returns them, by their values (Sentinel `docs/features/identity/rbac.md`,
  Role Wire Format), each named as Domain Terms names it, such as
  "Vulnerability analyst", and a role that the pinned contract does not list
  as received (Unknown Values); a user without roles shows "No roles", the
  precise name of the absence (Absent Values). `docs/design-system.md`
  (Representation of a User) defines how they look.
- **Link to the user.** A user who is the record of a row, as in Users of
  Administration (`docs/screen-map.md`, Areas and Screens), is a link to
  their page as the identifier of the row, without a preview, since the row
  shows the user. A user neither is a link nor shows a preview where the
  representation is part of another control, such as an option of a user
  picker, the value of a filter, the account button, or the account menu,
  nor in the heading of their page, nor in the preview of the user itself.
- **Inactive user** (`active` is `false`). The label "Inactive" follows the
  name, and the avatar is the generated one, in gray, never a profile
  picture, which Sentinel does not keep for an inactive user (Sentinel
  `docs/features/identity/user-avatars.md`, Invariants and Writers), so that
  the compact form shows the state at a glance too; in the compact form, the
  accessible name and the tooltip end with "(inactive)".
- **Bot account** (`bot` is `true`), an account that an automation operates
  instead of a person. The label "Bot" follows the name; in the compact form,
  the accessible name and the tooltip end with "(bot)". A bot account is
  still a user, with its own avatar, the generated one, which is square and
  in inverted colors, never a profile picture, which shows a person (Sentinel
  `docs/features/identity/user-management.md`, Bot Accounts), so that a list
  of avatars shows at a glance which actions are automated.
  An inactive bot account shows "Bot", then "Inactive", and in the compact
  form ends with "(bot) (inactive)".
- **No recorded actor.** A recorded action whose actor is `null`, such as one
  of a system task or of an external provisioning sync (Sentinel
  `docs/features/identity/rbac.md`, Actor Identities), shows "System" with the
  Sentinel mark instead of an avatar, so that it differs from a person and
  from a bot account. It is not a link and shows no preview.
  Only the actor of a recorded action is "System": another field without a
  user, such as the assignee of an unassigned Ticket or the user who set a
  priority override, which no system task sets (Sentinel
  `docs/features/tickets/ticket-priority.md`, Manual Override), is an absent
  value (Absent Values).
- **Sizes.** Three sizes, small, medium, and large. `docs/design-system.md`
  (Representation of a User; Labels) defines their dimensions, where each is
  used, and how the labels look, never by color alone (Accessibility).

## Open Decisions

No decision is open. A decision that is not taken yet is listed here, with
who takes it, and every design that depends on it waits for it; so is a
behavior of this document that does not take effect yet, with what it waits
for and how the screens show meanwhile.
