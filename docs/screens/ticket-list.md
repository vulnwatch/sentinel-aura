# Ticket list

This screen document records the Ticket list as built (`docs/conventions.md`,
Screen Documents). It follows the foundation documents and states only what
the screen adds to them: the views and the attention summary belong to
`docs/screen-map.md` (Ticket List Views; Attention Summary), the presentation
of the values of a Ticket to `docs/design-system.md` (Values) and
`docs/behaviors.md` (Deadlines), and the layout of a list to
`docs/design-system.md` (Lists; Tables). Backend behavior and the API
contract belong to Sentinel (`README.md`, Specification Boundary).

## Purpose

The Ticket list shows the Tickets in the views of `docs/screen-map.md`
(Ticket List Views), which the user refines with a search, filters, and the
sorting of its columns. It is the landing of every user. Vulnerability and
restricted analysts work their queues in it, starting from the queue of new
Tickets; every other user finds a Ticket in it, starting from all of them.
The attention summary above the views shows every user the Tickets that need
attention. The analysts create from it, by hand, a Ticket that Sentinel did
not create by itself, such as one for a CVE under embargo that Sentinel does
not know yet, or one without a CVE. The analysts who hold
`manage_confidentiality` also follow the embargoes in the Embargo view, and
the summary counts for them those whose Coordinated Release Date has passed;
for the analysts who hold
`triage_ticket`, it also counts the SUSE Bugzilla bugs that ask the security
team for information (`docs/screen-map.md`, Users and Frequent Tasks;
Landing; Ticket List Views; Attention Summary).

## Access

- Every signed-in user opens it; it needs no capability. It shows the Tickets
  that List Tickets returns to the user, whose scope, access grants, and
  package maintainership decide which confidential Tickets they are
  (Sentinel `docs/features/tickets/tickets.md`, List Tickets; Sentinel
  `docs/features/identity/rbac.md`, Scope and Confidential Ticket
  Visibility).
- Two views, and two counts of the attention summary, show only to some users,
  as Get Current User describes them (Sentinel
  `docs/features/identity/authentication.md`, Get Current User;
  `docs/screen-map.md`, Roles, Principles):
  - Assigned to me, to a user who can be the assignee of a Ticket: one whose
    `assignment_eligibility` is `all` or `non_confidential` (Sentinel
    `docs/features/identity/rbac.md`, Assignment Eligibility Wire Format);
  - Embargo and the Embargo expired count, to a user whose `capabilities`
    include `manage_confidentiality` (Sentinel
    `docs/features/identity/rbac.md`, Capabilities);
  - the Bugzilla needinfo count, to a user whose `capabilities` include
    `triage_ticket`, which its operation requires (Sentinel
    `docs/features/identity/rbac.md`, Endpoint Permission Map). For any other
    user the list does not read it.
- Create Ticket shows to a user whose `capabilities` include `create_ticket`,
  and Confidential in its dialog to one whose `capabilities` include
  `manage_confidentiality`, which a request that sets the confidentiality of
  the new Ticket needs as well (Actions; Sentinel
  `docs/features/identity/rbac.md`, Endpoint Permission Map (Tickets);
  Business Rule 13).

## Navigation

- Path: `/tickets` (`docs/screen-map.md`, Areas and Screens), with these
  search parameters, each value as text and a parameter with several values
  once for each, such as `status=new&status=analysis`:

  | Parameter | Values | Without it |
  |---|---|---|
  | `view` | `new`, `unassigned`, `analysis`, `analyzed`, `assigned-to-me`, `embargo` | The All view |
  | `search` | The search term, at most 500 characters, without surrounding whitespace and without U+0000, which Sentinel rejects (Sentinel `docs/api-spec.md`, Query Parameter Length Limit; Inadmissible Characters in Request Input) | No search |
  | `assignee` | The `id` of a user, a UUID in lower case, never the username, which can change, or `none` for the Tickets without an assignee, in the All, Analysis, Analyzed, and Embargo views only (Sentinel `docs/api-spec.md`, User Identifier Resolution) | No filter by assignee |
  | `status` | One or more of `new`, `analysis`, `analyzed`, `resolved`, `ignored`, `duplicated`, in the All and Embargo views only | No filter by status |
  | `ignore_reason` | One or more of `not_shipped`, `cve_rejected`, `cna_policy`, `other`, in the All and Embargo views only | No filter by ignore reason |
  | `embargo` | `expired`, in the Embargo view only: a Coordinated Release Date that has passed | No filter by embargo |
  | `severity` | One or more of `critical`, `high`, `medium`, `low`, `none`, `unresolved` | No filter by severity |
  | `priority` | One or more of `p1`, `p2`, `p3`, `p4`, `unresolved` | No filter by priority |
  | `phase` | One or more of `triage`, `submission`, `um`, `qa`, `done`: the current phase | No filter by current phase |
  | `overdue` | One or more of `triage`, `submission`, `um`, `qa`: the phases whose milestones are past due | No filter by overdue phase |
  | `sort` | `ticket`, `status`, `severity`, `priority`, `deadline`, `coordinated-release-date`, `last-modified`: a sortable column that the view shows | The sorting of the view |
  | `order` | `asc` or `desc` | The first direction of the column |
  | `page` | A whole number from 1 to 2147483647, the largest page that Sentinel accepts (Sentinel `docs/api-spec.md`, Pagination) | The first page |

  The URL leaves out a parameter whose value is the one of the last column,
  such as the first page, the sorting of the view, or the first direction of
  the column that sorts the rows.
- Any other search parameter, a value that the list does not accept, a
  parameter other than a filter that the URL gives more than once, and the
  assignee filter given more than once are removed from the URL in place of
  the URL in the browser history, before the list reads anything
  (`docs/behaviors.md`, Invalid Search Parameters). So are a status filter
  and an ignore reason filter in a view whose statuses its filters fix, an
  assignee filter in a view without the Assignee column, New, Unassigned,
  and Assigned to me, whose Tickets have no assignee or the one that their
  filters fix, an embargo filter outside the Embargo view, and a sorting
  that the list does not accept, such as by a column that the view does not
  show, with its order. A filter keeps the values that it knows, once each,
  in the order of the table above, a search term loses its surrounding
  whitespace, the `id` of an assignee is given in lower case, and a
  parameter that names the value of the last column, such as `page=1`, is
  left out, all in place of the URL in the browser history.
  A user who is not shown a view, Assigned to me or Embargo (Access), sees
  the All view for its `view`, and the list removes that parameter in the
  same way once it knows the user, with those that the All view does not
  accept, such as the embargo filter or a sorting by Coordinated Release
  Date, also when a read of the signed-in user tells during the session that
  the user is no longer shown the view (`docs/behaviors.md`, The Signed-in
  User); no request carries them. The other parameters and the fragment
  stay.
- The Tickets entry of the sidebar and `/`, the landing, lead to
  `/tickets?view=new` for a user who holds `triage_ticket`, and to `/tickets`
  for every other user. `/` leads there in place of itself in the browser
  history, from every way to the landing, such as the product name, "Go to
  the start page", and Sign in without a saved URL (`docs/screen-map.md`,
  Sidebar; Landing; Browser History).
- A view and a page are each an entry of the browser history, and so are a
  search, a change of the filters, and a sorting, which keep the view
  (`docs/design-system.md`, Lists). A tab opens its view at its first page,
  without the search, the filters, and the sorting that the user applied, so
  that the list agrees with the count of the tab. Search all Tickets, in a
  view that a search leaves empty (States, Empty), opens the All view with
  the search alone, as a new entry of the browser history, so that back
  returns to the view with its search, filters, and sorting.
- Each row links to its Ticket, `/tickets/{ticket_id}`. Its CVE ID is not a
  link: the address of the CVE would lead to the same Ticket
  (`docs/screen-map.md`, Links Between Areas). Each count of Tickets of the
  attention summary links to the list refined to its Tickets: Embargo
  expired to the Embargo view, every other count to the All view. Bugzilla
  needinfo links to the Bugzilla search of its read, on another site
  (`docs/behaviors.md`, Links to Other Sites).

## Content

- The heading "Tickets", and the page title "Tickets – Sentinel".
- **Create Ticket**, a primary button with `plus`, at the end of the heading
  row, for a user who holds `create_ticket` (Access; Actions;
  `docs/design-system.md`, Lists). When the attention summary fills the row,
  it wraps to a row of its own, at its end. A read of the signed-in user that
  takes `create_ticket` away removes it, and leaves its dialog open
  (`docs/behaviors.md`, The Signed-in User), as Add package does
  (`docs/screens/ticket.md`, Actions).
- **Attention summary**, in the heading row after the heading, named "Needs
  attention" for assistive technologies: the counts of `docs/screen-map.md`
  (Attention Summary), in this order, Embargo expired only for a user who
  holds `manage_confidentiality` and Bugzilla needinfo only for a user who
  holds `triage_ticket` (Access). Each count of Tickets is read from List
  Tickets, `GET /api/v1/tickets`, with its filters and `per_page=1`, as
  `meta.total`, so that it counts the Tickets that the user sees, and is a
  link to the view of its Tickets with the same filters, so that the count
  and the rows agree.
  Active P1, Embargo expired, and Bugzilla needinfo stand alone, and the four
  overdue counts, which never count the same Ticket, form the group "Overdue"
  after them (`docs/design-system.md`, Lists): each shows its phase, as
  "1 Triage", and is read with the name of the group, as "1 Triage overdue".

  | Count | Filters of List Tickets | Link |
  |---|---|---|
  | Active P1 | `priority=p1`, `status=new`, `status=analysis`, `status=analyzed` | `/tickets?status=new&status=analysis&status=analyzed&priority=p1` |
  | Embargo expired | `is_confidential=true`, `coordinated_release_passed=true` | `/tickets?view=embargo&embargo=expired` |
  | Triage overdue | `current_phase=triage`, `overdue=triage` | `/tickets?phase=triage&overdue=triage` |
  | Submission overdue | `current_phase=submission`, `overdue=submission` | `/tickets?phase=submission&overdue=submission` |
  | UM overdue | `current_phase=um`, `overdue=um` | `/tickets?phase=um&overdue=um` |
  | QA overdue | `current_phase=qa`, `overdue=qa` | `/tickets?phase=qa&overdue=qa` |

  The counts do not depend on the view, the search, the filters, or the
  sorting. They are read again as the screen's data is, such as when the tab
  of the browser returns to the foreground (`docs/behaviors.md`, Loading).

  **Bugzilla needinfo** is `count` of Get Bugzilla Needinfo Count,
  `GET /api/v1/bugzilla/needinfo-count`, followed by its label, as a link to
  `url`, the Bugzilla search that lists the counted bugs (Sentinel
  `docs/features/integrations/bugzilla-needinfo-count.md`, Get Bugzilla
  Needinfo Count; Search URL). The link ends with the mark of a count that
  leads to another site (`docs/design-system.md`, Lists), and assistive
  technologies read it as "4 Bugzilla needinfo (another site)". Its read is
  its own, so that Bugzilla, which Sentinel can take about 15 seconds to
  read, delays neither the other counts nor the rows; it is read again as
  the other counts are. Until a read returns a web address
  (`docs/behaviors.md`, Links to Other Sites), the count is not a link; once
  one has, a later failure keeps the link, since `url` is the same for every
  response of a release. `authenticated`, which tells whether the count can
  include restricted bugs or only public ones, is not shown: the count can
  differ from the bugs that the search lists to each person whatever its
  value (`docs/screen-map.md`, Attention Summary), and the number is enough
  to tell whether requests wait in Bugzilla.
- The views as tabs, named "Views" for assistive technologies, each its name
  followed by the number of its Tickets, with the line that sets New and
  Unassigned apart before Analysis, the first view after them
  (`docs/screen-map.md`, Ticket List Views; `docs/design-system.md`, Lists).
  The number comes from List Tickets with the filters of the view and
  `per_page=1`, as `meta.total` (Sentinel `docs/features/tickets/tickets.md`,
  List Tickets), without the page, the sorting, the search, and the filters of
  the list. The number of the view that the list shows is read again when its
  view opens and with each read of the list, such as another page, so that
  the tab and the list agree; the others are read again as the screen's data
  is.
- **The toolbar**, after the tabs (`docs/design-system.md`, Lists):
  - the search field, "Search Tickets", which takes at most 500 characters,
    the longest term that Sentinel accepts (Sentinel `docs/api-spec.md`,
    Query Parameter Length Limit). List Tickets matches the term against the
    identifier, the CVE ID, the package names, the external identifiers, the
    Ticket's own title, and the title of the CVE of each Ticket (Sentinel
    `docs/features/tickets/tickets.md`, Search);
  - Filters, whose popover holds Assignee, then a group of checkboxes for
    each other filter below, and ends with Clear filters, which removes the
    filters and keeps the search and the view.

  | Filter | Values | Of List Tickets |
  |---|---|---|
  | Assignee, in the views that show the Assignee column | Any assignee, Unassigned, then the users who are the assignee of a Ticket that the user can see | `assignee`: the `id` of the user, or `none` for Unassigned |
  | Status, in the All and Embargo views only | New, Analysis, Analyzed, Resolved, Ignored, Duplicated, each with its mark | `status` (Sentinel `docs/features/tickets/tickets.md`, Statuses) |
  | Ignore reason, in the All and Embargo views only | Not shipped, CVE rejected, CNA policy, Other | `ignore_reason`: a reason matches only an Ignored Ticket (Sentinel `docs/features/tickets/tickets.md`, Ignore Reason; List Tickets) |
  | Embargo, in the Embargo view only | Expired | `coordinated_release_passed=true`: a confidential Ticket whose Coordinated Release Date is at or before the instant at which Sentinel evaluates the read (Sentinel `docs/features/tickets/tickets.md`, List Tickets, Embargo filters) |
  | Severity | Critical, High, Medium, Low, None, each with its mark, and Not set for a Ticket without a severity | `severity`, with `unresolved` for Not set |
  | Priority | P1, P2, P3, P4, each with its mark, and Not set for a Ticket that is not yet prioritizable | `priority`, the effective priority, with `unresolved` for Not set (Sentinel `docs/features/tickets/ticket-priority.md`, Persistence and Effective Priority) |
  | Current phase | Triage, Submission, UM, QA, Done | `current_phase`; a Ticket without a current phase matches none (Sentinel `docs/features/tickets/ticket-deadlines.md`, Current Phase Filter) |
  | Overdue | Triage, Submission, UM, QA | `overdue`: a phase whose milestone is past due and not completed (Sentinel `docs/features/tickets/ticket-deadlines.md`, Ticket-Level Overdue Filter) |

  A filter with several values matches a Ticket that has any of them, and the
  filters and the search together match a Ticket that each of them matches
  (Sentinel `docs/api-spec.md`, Filtering; Enum Filter Validation).
  Ignore reason is a filter of its own, which no status needs, and checking a
  reason changes no other filter: with a status other than Ignored, it
  matches no Ticket of that status, and the list says that none match the
  filters (States). CNA policy lists the Tickets that the CNA auto-ignore
  policy ignored without review, so that an analyst reviews them (Sentinel
  `docs/features/tickets/cna.md`, A Curated Policy per CNA). The reasons have
  the names that the details of a Ticket give them, which show the reason of
  an Ignored Ticket (`docs/screens/ticket.md`, Content, Details); the rows
  do not show it, so that the Status column keeps its width from one page to
  the next and leaves its room to the other columns.

  **Assignee** is a filter of one user among many (`docs/design-system.md`,
  Lists; Forms), the first of the popover. Its menu holds the search field
  "Search users", and offers, while the field is empty, Any assignee, which
  removes the filter, and Unassigned, which also finds the Tickets without
  an assignee in New, Resolved, Ignored, and Duplicated, which the
  Unassigned view leaves out; then, after a line, the users of List Ticket
  Assignees, `GET /api/v1/tickets/assignees`: those who are the current
  assignee of a Ticket that the user can see, in any status, each once, by
  username, an inactive user and a bot account with their labels, and the
  signed-in user, in their place, with the label You (Sentinel
  `docs/features/tickets/tickets.md`, List Ticket Assignees;
  `docs/design-system.md`, Labels). It reads the first 20 as the menu opens,
  without a term, and those that match from 2 characters, with `search`,
  each time the menu opens and for each term, and not when the tab returns
  to the foreground (`docs/behaviors.md`, Loading). Its field shows the
  value that applies: Any assignee, Unassigned, or the user in the full form
  with the username and the labels. The user comes from Get User,
  `GET /api/v1/users/{user}` with the `id`, since the users that the menu
  lists need not hold the user that applies, as after a reload or from a
  shared link (Sentinel `docs/features/identity/user-management.md`, Get
  User). The list reads it with its own data, as it opens with the filter
  and as the filter changes, so that the field shows the user as the popover
  opens. While that read loads, such as just after a user is chosen in the
  menu, the field shows the loading indicator, and when it fails, such as
  for an `id` that names no user, "Unknown user" in `fg-muted`; the list
  applies the filter meanwhile, and an `id` that names no user matches no
  Ticket (Sentinel `docs/api-spec.md`, User Identifier Resolution).
- The table of the Tickets of the view, "Tickets" for assistive
  technologies, from List Tickets with the filters of the view, the search
  and the filters that the user applied, the sorting, the page, and
  `per_page=20`. A filter with several values repeats its parameter, such as
  `status=analysis&status=analyzed` (Sentinel `docs/api-spec.md`, Enum Filter
  Validation).

| View | Filters | Sorted by | Columns |
|---|---|---|---|
| New | `status=new` | Priority, then deadline | Ticket, CVE, Title, Packages, Severity, Priority, Deadline |
| Unassigned | `status=analysis`, `status=analyzed`, `assignee=none` | Priority, then deadline | Ticket, CVE, Title, Packages, Status, Severity, Priority, Deadline |
| Analysis | `status=analysis` | Priority, then deadline | Ticket, CVE, Title, Packages, Severity, Priority, Deadline, Assignee |
| Analyzed | `status=analyzed` | Priority, then deadline | Ticket, CVE, Title, Packages, Severity, Priority, Deadline, Assignee |
| All | None | Last modified | Ticket, CVE, Title, Packages, Status, Severity, Priority, Deadline, Assignee, Last modified |
| Assigned to me | `assignee` with the `id` of the signed-in user, `status=analysis`, `status=analyzed` | Priority, then deadline | Ticket, CVE, Title, Packages, Status, Severity, Priority, Deadline |
| Embargo | `is_confidential=true` | Coordinated Release Date | Ticket, CVE, Title, Packages, Status, Coordinated Release Date, Deadline, Assignee |

- A view omits a column whose value its filters fix: Status where the view
  has one status, Assignee where it has none or only the signed-in user.
  Embargo, which follows the embargoes by their dates, also omits Severity,
  Priority, and Last modified; the severity and priority filters still
  refine it.
- Assigned to me filters by the user's `id`, which never changes, rather than
  by the username (Sentinel `docs/api-spec.md`, User Identifier Resolution).
- **Sorting.** The user sorts by these columns by pressing their headers
  (`docs/design-system.md`, Tables), the first press on another column in its
  first direction:

  | Column | `sort_by` | First direction |
  |---|---|---|
  | Ticket | `ticket_id`, by its number | Descending, the newest first |
  | Status | `status`, from New to Duplicated | Ascending |
  | Severity | `severity`, from Critical to None, and a Ticket without one last | Descending |
  | Priority | `priority_then_current_due` | Descending |
  | Deadline | `current_due_at` | Ascending, the earliest first |
  | Coordinated Release Date | `coordinated_release_at` | Ascending, the earliest first |
  | Last modified | `updated_at` | Descending, the most recent first |

  The CVE, Title, Packages, and Assignee columns are not sortable. Priority,
  then deadline, the sorting of the queues, is `priority_then_current_due`
  descending: by effective priority, P1 first, then P2 to P4, and a Ticket
  without a priority last; within one priority by the due date of the current
  phase, the deadline that the row's badge names (`docs/behaviors.md`,
  Deadlines), earliest first, so that a past deadline comes before one still
  ahead, and a Ticket without a deadline last. Ascending reverses both keys,
  and a Ticket without a priority or a deadline stays last. Deadline sorts by
  that due date alone, and a Ticket without a deadline is last in either
  direction (Sentinel `docs/features/tickets/ticket-deadlines.md`, Current
  Due Date; Sentinel `docs/api-spec.md`, Semantic Sort Fields; Nullable Sort
  Field Ordering). Tickets that the keys leave equal follow their internal
  `id`, in the direction of `sort_order` (Sentinel `docs/api-spec.md`,
  Deterministic Pagination Ordering), which is a UUIDv7 (Sentinel
  `docs/features/tickets/tickets.md`, Ticket Identification), so the newest
  Ticket comes first when descending. Last modified, the sorting of the All
  view, is `updated_at` descending, the most recent first. Coordinated
  Release Date, the sorting of the Embargo view, is `coordinated_release_at`
  ascending: the dates that have passed first, then the nearest, and a
  Ticket without a date last in either direction (Sentinel
  `docs/features/tickets/tickets.md`, List Tickets, Embargo filters; Sentinel
  `docs/api-spec.md`, Nullable Sort Field Ordering).
- **Ticket**: the identifier, which names the row, as a link to the Ticket at
  weight 500, followed by `lock` when the Ticket is confidential
  (`docs/design-system.md`, Tables; Confidential Tickets).
- **CVE**: the CVE ID as text, at the weight of the row, since it is not a
  link (Navigation; `docs/design-system.md`, Type Scale), or an absent value
  for a Ticket without a CVE.
- **Title**: the title of the Ticket, its own `title`, otherwise that of its
  CVE, `cve.title`, or an absent value without either
  (`docs/design-system.md`, Ticket Title). The search matches both titles
  (Sentinel `docs/features/tickets/tickets.md`, Search), so a row that it
  matches by the title of its CVE shows the Ticket's own title instead, when
  it has one. The column takes the width that the others leave, at least
  100 px, and cuts a longer title with an ellipsis, which assistive
  technologies read whole.
- **Packages**: the package names of the Ticket, `package_names`, in the
  order that List Tickets returns them (Sentinel
  `docs/features/tickets/tickets.md`, TicketSummary): the first, then "+N"
  with the others (`docs/design-system.md`, Tables), such as "1 more package:
  fictional-zlib" for assistive technologies, or an absent value for a Ticket
  without packages. The search matches package names, so the column shows
  why a row matches when the name that matches is among those that it names.
- **Status**, **Severity**, and **Priority**: as `docs/design-system.md`
  (Ticket Status; Severity; Priority) shows them, the effective priority
  included. The cell of the priority is the button of its explanation
  (`docs/design-system.md`, Priority, Explanation), which shows the fields
  that List Tickets returns for the row: `priority`, `priority_automatic`,
  `priority_override`, `priority_override_by`, `priority_override_at`, and
  `priority_automatic_basis` (Sentinel `docs/features/tickets/tickets.md`,
  TicketSummary; PriorityBasis; PriorityEvidence).
- **Deadline**: the deadline badge (`docs/behaviors.md`, Deadlines), which
  compares the dates with the instant at which the data of the list arrived,
  the same for every row. A Ticket without a deadline leaves the place empty.
- **Coordinated Release Date**: `coordinated_release_at`, as a date and time
  (`docs/behaviors.md`, Display), not as the days that remain to it, which
  only a deadline shows; or an absent value for a confidential Ticket without
  one. When an SLA applies to a Ticket with a date, its deadlines divide the
  window up to that date, and its QA deadline is that date (Sentinel
  `docs/features/tickets/ticket-deadlines.md`, Deadline Window; Coordinated
  Release Window; Null Due Dates), so the Deadline column shows how the
  remediation keeps to the embargo.
- **Assignee**: the user in the full form at the small size, which links to
  their page and shows the preview of the user (`docs/behaviors.md`,
  Representation of a User), or
  "Unassigned", the precise name of the absence (`docs/behaviors.md`, Absent
  Values).
- **Last modified**: `updated_at`, as a date and time (`docs/behaviors.md`,
  Display). It is the last change of the Ticket record, whose columns include
  its status and its automatic priority (Sentinel `docs/data-model.md`,
  Ticket); Sentinel does not state whether a change of the packages,
  references, or CVSS assessments of a Ticket moves it, so the column names a
  modification of the Ticket, not its last activity.
- **Pagination**, below the table, when the view has more than one page
  (`docs/design-system.md`, Lists).

## Actions

**Create Ticket**, Create Ticket, `POST /api/v1/tickets`, for a user who
holds `create_ticket`, from the heading row and from the empty state of the
All view (States; Sentinel `docs/features/tickets/tickets.md`, Manual
Creation; Title and Description; Create Ticket):

- It opens a dialog at most 560 px wide (`docs/design-system.md`, Dialogs),
  titled "Create Ticket". Its text, in `fg-muted`, says what the creation does
  for the user: "Once created, the Ticket opens, assigned to you, in
  Analysis.", since Sentinel assigns the new Ticket to a creator who can be
  its assignee, or "Once created, the Ticket opens in New, without an
  assignee." for a user whose assignment eligibility does not admit it: `all`
  admits every Ticket, `non_confidential` a Ticket that is not confidential,
  and a value that the pinned contract does not list none
  (`docs/screen-map.md`, Roles, Principles; Sentinel
  `docs/features/identity/rbac.md`, Business Rule 10). The text follows
  Confidential as the dialog shows it, and the latest read of the signed-in
  user.
- Then its form (`docs/design-system.md`, Forms):
  - Title, a single-line field, which takes the focus as the dialog opens,
    described "Required without a CVE ID. It takes the place of the title of
    the CVE.": the Ticket's own title (`docs/design-system.md`, Ticket
    Title);
  - Description (optional), a multi-line field, described "What the issue
    is, who reported it, and where it is discussed. It takes the place of
    the description of the CVE.": the Ticket's own description (same
    section);
  - on one row, CVE ID (optional), a single-line field, and Severity
    (optional), a select of Not set, then Critical, High, Medium, Low, and
    None, each with its mark (`docs/design-system.md`, Severity), Not set as
    the dialog opens. While CVE ID holds text other than whitespace,
    Severity is disabled and shows "From the CVE", since Sentinel then
    derives the severity from the CVSS assessments of the CVE and refuses a
    severity sent with it (same document, Severity Resolution; Create
    Ticket), and the choice returns once CVE ID is empty again
    (`docs/design-system.md`, Forms);
  - for a user who held `manage_confidentiality` as the dialog opened,
    Confidential, a checkbox with `lock` after its label, described "Only
    the users who see every Ticket, those you grant access to, and the
    maintainers of its packages see it. For a vulnerability under embargo."
    (Sentinel `docs/features/tickets/tickets.md`, Confidential Tickets). It
    stays while the dialog is open, also when a read of the signed-in user
    takes the capability away (`docs/behaviors.md`, The Signed-in User), so
    that the choice of a confidential Ticket is never dropped from a request
    that the user then sends: Sentinel refuses it instead.
- Then Cancel and Create Ticket, a primary button.
- The form checks before sending (`docs/behaviors.md`, Where Errors Appear),
  each length counted by code point:
  - a title or a CVE ID: with neither, "Enter a title or a CVE ID." at Title,
    since no one could recognize such a Ticket, although Sentinel creates
    it; a CVE ID typed meanwhile also removes that error;
  - Title, at most 256 characters, "Enter at most 256 characters.", and
    Description, at most 4,096, "Enter at most 4,096 characters.", as the
    pinned OpenAPI document publishes them (Sentinel `docs/api-spec.md`,
    Published Input Constraints). A title or a description of whitespace
    alone counts as none and is not sent, since Sentinel takes neither;
  - CVE ID, as Associate CVE… checks it (`docs/screens/ticket.md`,
    Actions): without its surrounding whitespace, with `CVE-` in any letter
    case, "Enter at most 20 characters." and "Enter a CVE ID, such as
    CVE-2099-1234."; a CVE ID of whitespace alone counts as none and is not
    sent.

  Every error of a check shows at its field, and each error goes once the
  input of its field changes. After each submission that fails, its errors
  are announced and the focus stays where it was (`docs/behaviors.md`,
  Accessibility, Announcements), and an error that goes as the user types
  moves the focus nowhere.
- The request sends only what the user entered: the title and the
  description as typed, since Sentinel stores them without trimming them;
  the CVE ID in capitals, as Associate CVE… sends it; the severity chosen,
  only without a CVE ID; and `is_confidential: true` only when Confidential
  is checked, since its mere presence needs `manage_confidentiality`
  (Sentinel `docs/features/tickets/tickets.md`, Create Ticket).
- Create Ticket asks for no confirmation (`docs/behaviors.md`,
  Confirmation). Its input is a text other than whitespace in a field, a
  severity other than Not set, or Confidential checked, and before
  discarding it, on Cancel, on Escape, and before a navigation of the UI,
  the question says "The Ticket that you entered isn't created.", or, once a
  creation that Sentinel did not confirm has failed since the dialog opened,
  whatever the attempts after it, "Sentinel may have created the Ticket that
  you entered: the All view of the Ticket list shows it if it did.", the one
  view that is sure to show it (States, Empty), since a search, a filter, or
  another view can leave it out, and the list reads its Tickets again
  (below). While the creation
  is in progress, Create Ticket is busy, the fields are read-only and keep
  their input, the dialog cannot be closed, and a navigation asks nothing
  (`docs/behaviors.md`, Confirmation; Loading).
- Once Sentinel creates the Ticket, the screen of the new Ticket,
  `/tickets/{ticket_id}`, opens as a new entry of the browser history, and
  shows the result without a message (`docs/behaviors.md`, Outcome of a
  Change; `docs/screens/ticket.md`). When the user has left the Ticket list
  meanwhile, the message area says "Ticket created.", after the new Ticket
  as a link to its screen, such as "SNTL-42: Ticket created.". Whatever the
  outcome, the list then reads again the Tickets, the counts of the views,
  and the counts of Tickets of the attention summary, and the CVE that it
  sent, which the address of the CVE reads (`docs/screen-map.md`, Contract
  URLs).

## States

- **Loading.** The heading, the attention summary, Create Ticket, the tabs, the
  toolbar, and the header row of the table show at once; the loading indicator
  shows inside the frame of the table, below the header row, and a count that
  waits leaves its name alone (`docs/behaviors.md`, Loading;
  `docs/design-system.md`, Tables).
- **Another view, page, search, filter, or sorting.** The rows that show
  stay, with the columns and the pagination of their data, until the new rows
  arrive, and are marked by the progress bar along the top edge of the frame
  once the new rows take longer than 300 milliseconds (`docs/behaviors.md`,
  Loading). The tab of the new view, the search field, the filters, and the
  sorting of the header show the new state at once, the user of Assignee
  once Get User answers (Content); the rows of another view keep the
  sorting of their own. The focus stays where it was, and once the
  new rows show, assistive technologies announce what the list shows:
  "12 Tickets", "21–26 of 26 Tickets" when the list has more than one page,
  or the message of an empty state, also when the words are those of the
  previous list. The list as the screen opens is not announced: only a
  change of the view, the page, the search, the filters, or the sorting is
  (`docs/behaviors.md`, Accessibility, Focus after a navigation), also while
  the popover of Filters is open (`docs/behaviors.md`, Accessibility,
  Announcements; `docs/design-system.md`, Lists).
- **The focus.** When a new read removes the row whose priority holds the
  focus, the focus moves where the table moves it, to the table itself when
  the read leaves the view without rows, since the table stays with the
  empty state below its header row; when the explanation of that priority
  is open, it moves to the screen's heading as the explanation closes
  (`docs/behaviors.md`, Accessibility, Dialogs). When an error takes the
  place of the rows, the table leaves with them, and so does the table that
  shows without data, while the data loads, once the data arrives. When the
  rows, the table without data, the action of an empty state, the
  pagination, a tab, or a count of the attention summary leaves the page
  while it holds the focus, such as "Go to the first page" once the rows
  arrive, the pagination when an error takes the place of the rows, the
  Clear filters of the empty state once it removed the search and the
  filters, Search all Tickets once the All view shows or back removes the
  search, or a tab, a count, or Create Ticket that a read of the signed-in
  user removes
  (Access), the focus moves to the screen's heading (`docs/behaviors.md`,
  Accessibility, Focus after an action).
- **Empty.** A view without Tickets says "No Tickets in this view.", on any
  page. A view that the user refined without Tickets that match says "No
  Tickets in this view match the search." when only a search applies and "No
  Tickets in this view match the filters." otherwise, on any page, and offers
  Clear filters as a secondary button: the search of the list searches the
  view alone, as a tab opens its view without it. In a view other than All,
  while a search applies, alone or with filters, Search all Tickets comes
  before Clear filters, 8 px apart on a row that wraps: a link that looks
  like a secondary button with `search`, to the All view with the search
  alone, at its first page and with its own sorting, without the filters,
  `/tickets?search={term}`, so that an analyst who searched a queue for a
  Ticket in another status reaches the view that holds every Ticket that
  they see. A page beyond the last of a list with Tickets says "There are
  no Tickets on this page." and offers "Go to the first page", a link that
  looks like a secondary button, in place of the pagination
  (`docs/behaviors.md`, Empty States). Each shows inside the frame, below
  the header row, and keeps the tabs and the toolbar. The All
  view without Tickets, not refined, also offers Create Ticket, a secondary
  button with `plus`, to a user who holds `create_ticket` (Actions): it is
  the one view that is sure to show the new Ticket, which Sentinel creates in
  Analysis or New.
- **Errors.** The default presentation applies to every failure
  (`docs/behaviors.md`, Errors): the error of the first read of the list
  replaces the screen; the error of a read of another view, page, search,
  filter, or sorting shows in place of the rows, inside the frame, and keeps
  the tabs and the toolbar; and the error of a new read of the rows that show
  shows above the frame, with the rows. A count of a view or of the attention
  summary whose read fails shows an en dash, read as "Not available" after the
  name of a view and as "not available" after the name of a count of the
  summary, until a later read of it succeeds; each read of the list reads it
  again. The menu of Assignee shows the failure of its read in place of its
  users, and its field "Unknown user" for any failure of Get User (Content).
  The screen handles no error code specifically: List Tickets and List
  Ticket Assignees document only the global responses (Sentinel
  `docs/features/tickets/tickets.md`, List Tickets; List Ticket Assignees),
  and the
  `503 BUGZILLA_UNAVAILABLE` of Get Bugzilla Needinfo Count, its answer when
  no count from Bugzilla is available, shows Bugzilla needinfo as not
  available, as any other failure of its read does (Sentinel
  `docs/features/integrations/bugzilla-needinfo-count.md`, Get Bugzilla
  Needinfo Count).
- **Errors of Create Ticket.** A failure shows in its form, which keeps the
  input (`docs/behaviors.md`, Where Errors Appear). The screen handles `422
  CVE_INVALID_FORMAT` and `409 TICKET_CVE_CONFLICT` at CVE ID, with the
  messages and the link to the Ticket that holds the CVE of Associate CVE…
  (`docs/screens/ticket.md`, States). A field error of a `VALIDATION_ERROR` for
  `title`, `description`, or `cve_id` shows at its field. Every other failure
  shows at the top of the form, in the presentation of a change, as a warning
  when Sentinel did not confirm it, after which the new Ticket may exist: the
  All view of the Ticket list shows it if it does, and Create Ticket again
  would create a second Ticket without a CVE, since Sentinel refuses a second
  Ticket only for the same CVE (Sentinel `docs/features/tickets/tickets.md`,
  CVE Resolution Behavior; Create Ticket; `docs/behaviors.md`, Default
  Presentation by Status; Retries and Unconfirmed Changes). The form never sends a severity
  with a CVE ID, nor a Coordinated Release Date, so `409
  TICKET_SEVERITY_DERIVED` and `422 TICKET_COORDINATED_RELEASE_BEFORE_CREATION`
  get no presentation of their own. A failure that ends after the user left the
  Ticket list shows in the message area after "Create Ticket: ", such as
  "Create Ticket: CVE-2099-0012 is already the CVE of SNTL-12.", the conflict
  without a link.

## Cross-references

- `docs/screen-map.md` — Users and Frequent Tasks; Areas and Screens;
  Sidebar; Links Between Areas; Browser History; Landing; Ticket List Views;
  Attention Summary; Contract URLs; Roles
- `docs/behaviors.md` — The Signed-in User; Errors; Invalid Search
  Parameters; Retries and Unconfirmed Changes; Unknown Values; Links to Other
  Sites; Loading and Empty States; Dates and Times; Confirmation; Outcome of
  a Change; Accessibility; Wording; Representation of a User
- `docs/design-system.md` — Type Scale; Values; Ticket Title; Other Values;
  Buttons and Links; Lists; Tables; Forms; Dialogs; Loading; Empty States;
  Errors in Place of Content; Menus, Popovers, and Tooltips; Representation
  of a User
- `docs/screens/ticket.md` — Actions (Associate CVE…); States
- Sentinel `docs/features/tickets/tickets.md` — Ticket Identification;
  Search; CVE Association (CVE Resolution Behavior); Manual Creation; Title
  and Description; Severity Resolution; Statuses; Ignore Reason;
  Confidential Tickets (Identifier Disclosure Boundary; Coordinated Release
  Date); PriorityBasis; PriorityEvidence; TicketSummary; List Tickets
  (Embargo filters); List Ticket Assignees; Create Ticket; Reassignment
- Sentinel `docs/features/identity/user-management.md` — Get User
- Sentinel `docs/features/tickets/cna.md` — A Curated Policy per CNA
- Sentinel `docs/features/integrations/bugzilla-needinfo-count.md` — Search
  URL; Get Bugzilla Needinfo Count; Security and Privacy; Known Limitations
- Sentinel `docs/data-model.md` — Ticket
- Sentinel `docs/features/tickets/ticket-priority.md` — Priority Levels;
  Exploitation Level; Persistence and Effective Priority; Automatic Priority
  Basis; Manual Override; API Surface
- Sentinel `docs/features/tickets/ticket-deadlines.md` — Due Dates (Deadline
  Window; Coordinated Release Window; Null Due Dates); Ticket-Level Overdue
  Filter; Ticket Current Phase (Relation to the Overdue Filter; Current Phase
  Filter); Sorting, Current Due Date
- Sentinel `docs/features/identity/authentication.md` — Get Current User
- Sentinel `docs/features/identity/rbac.md` — Capabilities; Endpoint
  Permission Map; Scope and Confidential Ticket Visibility; Business Rules
  (10; 13); Assignment Eligibility Wire Format
- Sentinel `docs/api-spec.md` — Query Parameter Length Limit; Inadmissible
  Characters in Request Input; Published Input Constraints; Pagination;
  Filtering; Enum Filter Validation; Sorting (Nullable Sort Field Ordering);
  User Identifier Resolution (User References in Responses)
