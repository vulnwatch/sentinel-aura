# Design System

This document defines the visual language of Sentinel Aura and the interface
patterns that its screens share: the themes and colors, contrast, type,
spacing and sizes, icons, focus and motion, the page layout, the presentation
of values, the reusable patterns, the representation of a user, and the
avatar. It is a foundation document (`docs/conventions.md`, Foundation
Documents): every screen follows it, and a screen that needs a color, a size,
or a pattern that it does not define changes this document first. It owns the
look of the UI and the look and interaction of its reusable patterns, such as
when a filter of a list applies; `docs/behaviors.md` owns the shared
behaviors that `docs/conventions.md` (Foundation Documents) lists for it,
such as when an error appears and what its message says. The areas, screens,
and navigation belong to `docs/screen-map.md`, and the technology stack, React
Aria Components styled with Tailwind CSS, and the Content Security Policy to
`docs/architecture.md` (Components and Styling; Security Headers). Backend
behavior, the API contract, and the obligations that the contract places on
clients belong to Sentinel (`README.md`, Specification Boundary).

Every rule taken from Sentinel is summarized next to the Sentinel section that
states it, and that section remains authoritative (`docs/conventions.md`,
Sentinel Cross-references). Sizes are in CSS pixels at the browser's default
text size of 16 px; the UI states them relative to the text size, so that a
larger text size of the browser enlarges them too. The breakpoint of the
sidebar is the one exception (Spacing and Sizes).

## Contents

- [Principles](#principles)
- [Themes and Colors](#themes-and-colors)
  - [Themes](#themes)
  - [Color Tokens](#color-tokens)
  - [Tones](#tones)
  - [Severity Marks](#severity-marks)
- [Contrast](#contrast)
  - [Requirements](#requirements)
  - [Exempt Elements](#exempt-elements)
  - [Contrast Table](#contrast-table)
- [Type](#type)
  - [Font](#font)
  - [Type Scale](#type-scale)
- [Spacing and Sizes](#spacing-and-sizes)
- [Icons](#icons)
  - [Icon Set](#icon-set)
  - [Icons by Need](#icons-by-need)
  - [Sentinel Mark](#sentinel-mark)
- [Focus and Motion](#focus-and-motion)
- [Page Layout](#page-layout)
  - [Sidebar](#sidebar)
  - [Account Menu](#account-menu)
  - [Main Content](#main-content)
  - [Sign In Page](#sign-in-page)
- [Values](#values)
  - [Severity](#severity)
  - [Priority](#priority)
  - [Ticket Status](#ticket-status)
  - [Ticket Title](#ticket-title)
  - [Deadline Badge](#deadline-badge)
  - [Track Milestones](#track-milestones)
  - [Confidential Tickets](#confidential-tickets)
  - [Labels](#labels)
  - [Other Values](#other-values)
- [Interface Patterns](#interface-patterns)
  - [Buttons and Links](#buttons-and-links)
  - [Lists](#lists)
  - [Tables](#tables)
  - [Timelines](#timelines)
  - [Detail Screens](#detail-screens)
  - [Forms](#forms)
  - [Dialogs](#dialogs)
  - [Messages](#messages)
  - [Loading](#loading)
  - [Empty States](#empty-states)
  - [Errors in Place of Content](#errors-in-place-of-content)
  - [Menus, Popovers, and Tooltips](#menus-popovers-and-tooltips)
- [Representation of a User](#representation-of-a-user)
- [Avatar](#avatar)
  - [Profile Picture](#profile-picture)
  - [Definition, Version 1](#definition-version-1)
  - [Palette](#palette)
  - [Versions](#versions)
  - [Test Vectors](#test-vectors)
- [Open Decisions](#open-decisions)

## Principles

- **One accent.** Blue marks what the user can act on and where the user is:
  primary actions, links, the current navigation entry, and the focus.
- **Red means now.** Red is reserved for what needs attention at once: an
  effective priority of P1, the automatic P1 that an override hides in the
  explanation of a priority (Priority), a deadline that has passed, an error,
  a failure, such as that of a source of a CVE or of the latest request of a
  track (Other Values), and the button that confirms a destructive action
  (Buttons and Links). Severity shows as a small mark beside its name, not as
  a red fill, so that red keeps that meaning.
- **Never color alone.** A text, an icon, or a shape always carries the same
  information as a color (`docs/behaviors.md`, Accessibility).
- **Quiet surfaces.** Lines separate the content, and only what floats above
  the page, such as a menu or a dialog, has a shadow.
- **One density.** Text of 15 px and table rows of 36 px, the same for every
  user: dense enough for the analysts' queues, open enough for occasional
  readers.
- **Tokens only.** A screen uses only the colors, type sizes, sizes, and
  patterns of this document. Its colors and type sizes are the tokens of
  Tailwind CSS, which replace Tailwind's default ones: a token is a utility
  class, such as `bg-surface`, `text-fg-muted`, or `text-14`, and code uses
  no other color or type size (`docs/conventions.md`, Components and
  Styling): a value that this document lacks is added to it first. The
  colors of the generated avatar are tokens too (Palette), while a profile
  picture shows its own (Profile Picture). The favicon, which the browser
  shows outside the page, has two colors of its own, outside the tokens
  (Sentinel Mark).

## Themes and Colors

### Themes

- The UI has a light and a dark theme. `docs/behaviors.md` (Preferences)
  defines which one shows.
- Each color token has one value per theme, and the theme applies to the
  whole page. Screens use the tokens and never a value or a style for one
  theme only, so that every screen is correct in both themes as built.
- The theme also sets the page's CSS `color-scheme`, so that the parts that
  the browser draws itself, such as scrollbars and the pickers of fields,
  follow it.
- The avatar has its own colors, those of the generated avatar or of a
  profile picture, the same in both themes (Avatar).

### Color Tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `canvas` | `#F6F8FA` | `#0D1117` | The page behind the content |
| `surface` | `#FFFFFF` | `#151B23` | Cards, the frame of a table and of a box within a part of a detail screen, menus, popovers, dialogs, and fields; a line of a list of the items of a group of a detail screen whose lines can hold a value at their end, under the pointer (Detail Screens) |
| `surface-2` | `#F6F8FA` | `#1A212A` | The header row of a table |
| `surface-hover` | `#F3F5F8` | `#1E2630` | A row, a menu item, or a quiet control under the pointer |
| `sidebar` | `#FFFFFF` | `#010409` | The sidebar |
| `sidebar-active` | `#EAEEF2` | `#1E2630` | The current entry of the sidebar, and an entry under the pointer |
| `fg` | `#1F2328` | `#E6EDF3` | Text |
| `fg-muted` | `#59636E` | `#9198A1` | Secondary text and icons: terms of a description list, column headers, counts, captions, placeholders, and the icons beside a text |
| `muted-on-fg` | `#9198A1` | `#59636E` | How many more values a "+N" has than its tooltip lists (Tables): `fg-muted` of the other theme, as a tooltip inverts the colors |
| `border` | `#D8DEE4` | `#2F3742` | Lines that separate: between rows, around cards and tables, between the parts of a detail screen, in menus, and at the edge of the sidebar |
| `border-strong` | `#818B98` | `#6E7681` | Boundaries that identify a control: fields, secondary buttons, checkboxes, radio buttons, and the selected view |
| `accent` | `#0969DA` | `#1F6FEB` | The fill of a primary button and of a selected checkbox or radio button |
| `accent-hover` | `#0757BA` | `#1A5FCC` | A primary button under the pointer |
| `on-accent` | `#FFFFFF` | `#FFFFFF` | Text and marks on `accent` |
| `link` | `#0969DA` | `#4493F8` | Links, and the icon and marker of the current navigation entry |
| `focus` | `#0969DA` | `#4493F8` | The focus ring |
| `danger-solid` | `#CF222E` | `#DA3633` | The fill of a danger button and of the P1 mark |
| `danger-solid-hover` | `#A40E26` | `#B62324` | A danger button under the pointer |
| `on-danger-solid` | `#FFFFFF` | `#FFFFFF` | Text and marks on `danger-solid` |
| `overlay` | `rgb(15 23 42 / 0.45)` | `rgb(1 4 9 / 0.7)` | The layer behind a dialog and behind the sidebar opened over the content |

### Tones

Five tones present a state. Each has a soft background, the color of text and
icons on it, and the color of an icon or mark on `surface` or `canvas`:
`{tone}-soft`, `{tone}-on-soft`, and `{tone}-icon`.

| Tone | Meaning | Soft, light / dark | On soft, light / dark | Icon, light / dark |
|---|---|---|---|---|
| `neutral` | No state, or a state that needs nothing | `#EFF2F5` / `#262C36` | `#3B434B` / `#C9D1D9` | `#6E7781` / `#9198A1` |
| `info` | In progress or active, or information | `#DDF4FF` / `#0D2A52` | `#0A3069` / `#A5D6FF` | `#0969DA` / `#4493F8` |
| `success` | Completed, or time remains | `#DAFBE1` / `#0E3320` | `#0F5323` / `#7EE2A8` | `#1A7F37` / `#3FB950` |
| `warning` | Needs attention soon, or not confirmed | `#FFF8C5` / `#3A2D00` | `#6C4400` / `#F2CC60` | `#9A6700` / `#D29922` |
| `danger` | Failed, overdue, or an error | `#FFEBE9` / `#4A111A` | `#A40E26` / `#FFA198` | `#CF222E` / `#F85149` |

`danger-on-soft` is also the color of the text of a field error and of an
attention count above zero, on `surface` or `canvas`. `warning-on-soft` is
also the color of a short text that asks for attention at the end of the
line of a record, on `canvas`, or on `surface` under the pointer (Detail
Screens), such as the missing release of a Product that keeps its Ticket from
Resolved.

### Severity Marks

The mark of a severity (Severity) has one color in both themes, saturated so
that the levels differ at a glance. The marks are decorative, because the name
of the severity always follows them (Exempt Elements).

| Token | Color | Severity |
|---|---|---|
| `mark-critical` | `#E5252A` | Critical |
| `mark-high` | `#F76B15` | High |
| `mark-medium` | `#F5C400` | Medium |
| `mark-low` | `#3B82F6` | Low |
| `mark-none` | `#8B949E` | None |

## Contrast

### Requirements

- Every text has a contrast of at least 4.5:1 against its background, in
  both themes (WCAG 2.2, 1.4.3 Contrast (Minimum)). The design system uses no
  lower minimum for large text.
- Every graphical element needed to understand the content or to identify a
  control and its state has a contrast of at least 3:1 against the colors
  next to it, in both themes (1.4.11 Non-text Contrast): the boundaries of
  fields and secondary buttons, the focus ring, the fill of a primary or
  danger button, the boundary of the selected view, an icon that carries a
  meaning without a text, the P1 mark, a field's error boundary, the
  progress bar of data that is being updated, and the line of the time left
  of a message.
- The icons of a Ticket status and of a message accompany a text that carries
  the same meaning, and meet 3:1 nonetheless.
- The ratios follow WCAG's definition of contrast ratio and relative
  luminance, truncated to two decimals so that a listed ratio never overstates
  the real one.
- A new token, a changed token, or a new pair of tokens that a pattern uses
  for text or for a needed graphical element adds or updates its row in the
  Contrast Table, and meets its minimum in both themes.

### Exempt Elements

These elements are decorative, or repeat what a text next to them states, so
WCAG sets them no minimum:

- the lines of `border`, wherever a pattern draws them, such as between rows,
  around cards, tabs, menus, and dialogs, and at the edge of the sidebar;
- the severity marks, which the name of the severity follows;
- the empty bars of a priority mark, whose label follows them;
- the lines that join the phases of a track (Track Milestones), the line and
  the boundaries of the markers of a timeline (Timelines), and the boundary of
  a label (Labels), whose icons and texts carry the meaning;
- the backgrounds that tell surfaces and states apart: `canvas`, `surface`,
  `surface-2`, `surface-hover`, `sidebar-active`, and the soft backgrounds of
  the tones, whose text carries their meaning;
- the background of the selected view, whose `border-strong` boundary and
  weight carry the selection;
- the background of the generated avatar, and a profile picture, against the
  page, because the avatar accompanies the user's name or is named by it
  (Representation of a User);
- disabled controls (1.4.3 and 1.4.11 exempt inactive components); and
- `overlay`.

### Contrast Table

Text, minimum 4.5:1:

| Foreground | Background | Light | Dark |
|---|---|---|---|
| `fg` | `canvas` | 14.83 | 16.01 |
| `fg` | `surface` | 15.79 | 14.65 |
| `fg` | `surface-2` | 14.83 | 13.72 |
| `fg` | `surface-hover` | 14.46 | 12.92 |
| `fg` | `sidebar` | 15.79 | 17.37 |
| `fg` | `sidebar-active` | 13.54 | 12.92 |
| `fg` | `neutral-soft` | 14.05 | 11.88 |
| `fg-muted` | `canvas` | 5.74 | 6.49 |
| `fg-muted` | `surface` | 6.11 | 5.94 |
| `fg-muted` | `surface-2` | 5.74 | 5.56 |
| `fg-muted` | `surface-hover` | 5.59 | 5.24 |
| `fg-muted` | `sidebar` | 6.11 | 7.05 |
| `fg-muted` | `sidebar-active` | 5.24 | 5.24 |
| `fg-muted` | `neutral-soft` | 5.44 | 4.81 |
| `link` | `canvas` | 4.87 | 6.10 |
| `link` | `surface` | 5.19 | 5.58 |
| `link` | `surface-hover` | 4.75 | 4.92 |
| `on-accent` | `accent` | 5.19 | 4.63 |
| `on-accent` | `accent-hover` | 6.81 | 5.91 |
| `on-danger-solid` | `danger-solid` | 5.35 | 4.60 |
| `on-danger-solid` | `danger-solid-hover` | 7.86 | 6.45 |
| `danger-on-soft` | `surface` | 7.86 | 8.90 |
| `danger-on-soft` | `canvas` | 7.38 | 9.73 |
| `warning-on-soft` | `surface` | 8.52 | 11.19 |
| `warning-on-soft` | `canvas` | 8.00 | 12.23 |
| `surface` (tooltip text) | `fg` (tooltip) | 15.79 | 14.65 |
| `muted-on-fg` (tooltip text) | `fg` (tooltip) | 5.42 | 5.17 |
| `neutral-on-soft` | `neutral-soft` | 8.94 | 9.09 |
| `info-on-soft` | `info-soft` | 11.25 | 9.29 |
| `success-on-soft` | `success-soft` | 8.26 | 8.81 |
| `warning-on-soft` | `warning-soft` | 7.90 | 8.73 |
| `danger-on-soft` | `danger-soft` | 6.86 | 7.79 |

Graphical elements, minimum 3:1:

| Element | Background | Light | Dark |
|---|---|---|---|
| `border-strong` | `canvas` | 3.24 | 4.11 |
| `border-strong` | `surface` | 3.45 | 3.76 |
| `border-strong` | `surface-hover` | 3.16 | 3.32 |
| `border-strong` | `neutral-soft` | 3.07 | 3.05 |
| `focus` | `canvas` | 4.87 | 6.10 |
| `focus` | `surface` | 5.19 | 5.58 |
| `focus` | `surface-2` | 4.87 | 5.23 |
| `focus` | `surface-hover` | 4.75 | 4.92 |
| `focus` | `sidebar` | 5.19 | 6.62 |
| `focus` | `sidebar-active` | 4.45 | 4.92 |
| `focus` | `neutral-soft` | 4.62 | 4.52 |
| `focus` | `info-soft` | 4.56 | 4.60 |
| `focus` | `success-soft` | 4.66 | 4.47 |
| `focus` | `warning-soft` | 4.81 | 4.35 |
| `focus` | `danger-soft` | 4.52 | 4.88 |
| `accent` | `canvas` | 4.87 | 4.08 |
| `accent` | `surface` | 5.19 | 3.73 |
| `accent` | `surface-2` | 4.87 | 3.49 |
| `danger-solid` | `canvas` | 5.03 | 4.10 |
| `danger-solid` | `surface` | 5.35 | 3.75 |
| `danger-solid` | `surface-hover` | 4.90 | 3.31 |
| `danger-solid` | `neutral-soft` | 4.76 | 3.04 |
| `link` | `sidebar` | 5.19 | 6.62 |
| `link` | `sidebar-active` | 4.45 | 4.92 |
| `neutral-icon` | `canvas` | 4.27 | 6.49 |
| `neutral-icon` | `surface` | 4.54 | 5.94 |
| `neutral-icon` | `surface-hover` | 4.16 | 5.24 |
| `info-icon` | `canvas` | 4.87 | 6.10 |
| `info-icon` | `surface` | 5.19 | 5.58 |
| `info-icon` | `surface-hover` | 4.75 | 4.92 |
| `info-icon` | `sidebar` | 5.19 | 6.62 |
| `info-icon` | `sidebar-active` | 4.45 | 4.92 |
| `success-icon` | `canvas` | 4.77 | 7.44 |
| `success-icon` | `surface` | 5.07 | 6.81 |
| `success-icon` | `surface-hover` | 4.65 | 6.01 |
| `warning-icon` | `canvas` | 4.57 | 7.49 |
| `warning-icon` | `surface` | 4.86 | 6.85 |
| `warning-icon` | `surface-hover` | 4.45 | 6.05 |
| `danger-icon` | `canvas` | 5.03 | 5.64 |
| `danger-icon` | `surface` | 5.35 | 5.16 |
| `danger-icon` | `surface-hover` | 4.90 | 4.55 |
| `danger-icon` | `danger-soft` | 4.66 | 4.51 |
| `info-icon` | `info-soft` | 4.56 | 4.60 |
| `neutral-icon` | `neutral-soft` | 4.04 | 4.81 |
| `success-icon` | `neutral-soft` | 4.52 | 5.52 |
| `danger-icon` | `neutral-soft` | 4.76 | 4.18 |
| `info-icon` | `neutral-soft` | 4.62 | 4.52 |
| `fg-muted` (knob of a switch that is off) | `neutral-soft` | 5.44 | 4.81 |
| `on-accent` (knob of a switch that is on) | `accent` | 5.19 | 4.63 |

The icon of the current phase of a track stands on the soft background of its
tone, and the icons of a pipeline on `neutral-soft` under the pointer (Track
Milestones); the rail of a switch that is on has the contrast of `accent` on
its background (Forms). The line of the time left of a message (Messages),
which tells that the message goes on its own, has the contrast of the text of
its message.
A mark drawn in `surface` inside a filled `{tone}-icon` or `danger-solid`
shape, such as the check of the Resolved status, has the contrast of the same
pair. The icon of a link to another site (Buttons and Links), an icon that
carries a meaning without a text, has the contrast of the text of its link,
and the icon of a priority override (Priority) has that of `fg-muted` text on
its background.
The colors of the generated avatar are in Palette.

## Type

### Font

**Choice:** Inter, as a variable font with its optical-size axis, in its
Latin and Latin Extended subsets, from `@fontsource-variable/inter` (SIL Open
Font License 1.1). It ships with the build and the UI's image serves it from
the UI's own origin, as the Content Security Policy allows (`font-src
'self'`; `docs/architecture.md`, Security Headers). While it loads, or where
the browser blocks downloaded fonts, the text shows in the system's sans-serif
font (`ui-sans-serif`, `system-ui`, `sans-serif`).

| Option | Impact |
|---|---|
| The system's fonts | No dependency, but the text, its widths, and its line breaks differ from one desktop to the next, and the reference screenshots, taken in the tooling image, show a font that users do not see |
| **Inter, served by the UI** (chosen) | The same letterforms and metrics for every user and in the reference screenshots. A font designed for screen interfaces, with tabular figures. One dependency without dependencies of its own, published with provenance attestations. The browser downloads the Latin subset, about 70 KB, and the Latin Extended one only for a text that needs it |

Monospace text uses the system's monospace font (`ui-monospace`,
`monospace`), only for a value that users copy character by character, such
as the reference of an error (`docs/behaviors.md`, Default Presentation by
Status).

### Type Scale

| Token | Size / line height | Use |
|---|---|---|
| `text-12` | 12 / 16 px | Labels (Labels), the headings of the sections of a menu, and the number of an entry of the sidebar |
| `text-13` | 13 / 20 px | Column headers, captions, the descriptions and errors of fields, the deadline badge, tooltips, and the "+N" of a cell |
| `text-14` | 14 / 20 px | The cells of a table, and the toolbar, attention counts, and pagination of a list |
| `text-15` | 15 / 24 px | Everything else: running text, the sidebar, buttons, menus, fields, and messages |
| `text-16` | 16 / 24 px | Level-two headings, the title of a dialog, and the product name |
| `text-20` | 20 / 28 px, letter spacing −0.025 em | The level-one heading of a screen |
| `text-40` | 40 / 44 px, letter spacing −0.025 em | A score that a form shows as the user changes its input, such as the Base score of a CVSS vector, as the calculator of FIRST shows it, with its severity below it in `text-20` |

The names state the sizes, so that a size shows in the code; Tailwind's own
names, such as `text-sm`, do not exist. The uses above and the weights below
are the defaults for a text that no pattern covers; a pattern's own value
wins.

- Weights: 400 for text; 500 for buttons, the labels of fields, and the
  identifiers that link to a record in a table; 600 for headings, the current
  navigation entry, the selected view, the P1 label, the numbers of the
  attention summary, and the number of an entry of the sidebar.
- Numbers that align in a column or change in place, such as counts, dates in
  a table, deadline badges, and pagination, use tabular figures.
- Text is in sentence case (`docs/behaviors.md`, Style); no text is set in
  capitals for style.

## Spacing and Sizes

- **Spacing** uses a grid of 4 px, with steps of 2 px below 12 px: 4, 6, 8,
  10, 12, 16, 20, 24, 32, and 40 px.
- **Heights:** buttons, single-line fields, menu items, and the rows of a
  table or of the sidebar are 24, 32, 36, 40, 44, or 56 px high, or at least
  that, as each pattern states.
- **Targets:** every target of a pointer is at least 24 by 24 px (WCAG 2.2,
  2.5.8 Target Size (Minimum)).
- **Widths:** a width that this document gives, such as that of a dialog, is
  a maximum: an element takes the width of its place when that is narrower,
  so that every screen works at 320 CSS pixels (Main Content).
- **Radii:** 4, 6, or 8 px, or round, as each pattern states; for the
  avatar, round for a person and 20 % of its size for a bot account and for a
  recorded action without an actor (Avatar; Representation of a User).
- **Shadows:** only floating elements have one: Tailwind's `shadow-lg` under
  menus, popovers, tooltips, and the messages of the message area (Messages),
  and `shadow-xl` under dialogs and the sidebar opened over the content.
- **Breakpoint:** one, at a window width of 1024 CSS pixels, which, unlike
  the other sizes, does not change with the text size. One media query
  decides how the sidebar shows (Sidebar). Whether a detail screen shows its
  side column beside its parts depends on the width of its main content,
  which follows the width of the sidebar and the text size, not on a second
  breakpoint of the window (Detail Screens).

## Icons

### Icon Set

**Choice:** Lucide, through `lucide-react` (ISC License). Its icons are React
SVG elements: no inserted HTML and no data URI, so they work under the
Content Security Policy with Trusted Types (`docs/architecture.md`, Security
Headers; `docs/conventions.md`, No Raw HTML Injection), and only the icons
that the code imports ship.

| Option | Impact |
|---|---|
| A set drawn in this repository | No dependency, but each icon is drawn by an agent, with uneven quality, and each new need waits for a drawing |
| **Lucide** (chosen) | More than 1,500 consistent icons on a 24-unit grid with a stroke of 2, the set that agents know best. No dependencies, releases with provenance attestations, several a month from one publisher |
| Heroicons | About 300 icons, no release since 2024 |
| Phosphor | No release since 2025, and releases without provenance attestations |
| Tabler | Comparable, with a second package |

- Icons keep Lucide's stroke width of 2 on its 24-unit grid and take the
  color of the text, or a `{tone}-icon` token. They are 16 px beside text of
  15 px and in menus and buttons, 14 px beside text of 13 or 14 px, and of
  another size only where a pattern states it, such as in the sidebar.
- An icon beside a text that names the same thing is hidden from assistive
  technologies. An icon alone in a control gives the control no name: the
  control has its own accessible name, which a tooltip shows, or the part of
  it that a pattern states, such as the action of a row of a table (Tables;
  Menus, Popovers, and Tooltips).
- The marks of severity, priority, and Ticket status (Values) and the
  Sentinel mark (Sentinel Mark) are drawn by this document, not taken from
  Lucide.

### Icons by Need

| Need | Lucide icon |
|---|---|
| Product name | The Sentinel mark, which is not a Lucide icon (Sentinel Mark) |
| Tickets, My packages, Fetchers, Administration | `ticket`, `package-check`, `cloud-download`, `settings` |
| Search | `search` |
| Collapse and expand the sidebar | `panel-left-close`, `panel-left-open` |
| The account button | `chevrons-up-down` |
| Account, API keys, Guides, About Sentinel, Sign out | `user`, `key-round`, `book-open`, `info`, `log-out` |
| Theme System, Light, Dark; the selected item of a menu, a selected checkbox | `monitor`, `sun`, `moon`; `check` |
| Create a record, add an item to a record, such as a reference to a Ticket, or associate a CVE with a Ticket | `plus` |
| Filters | `list-filter` |
| The sort of a column, ascending and descending | `arrow-up`, `arrow-down` |
| Previous and next page, previous and next month of a calendar | `chevron-left`, `chevron-right` |
| The calendar of a date field | `calendar` |
| Open a list of options | `chevron-down` |
| Dismiss or clear | `x` |
| Success, information, warning, and error messages | `circle-check`, `info`, `triangle-alert`, `circle-alert` |
| A deadline that has passed, an overdue milestone | `clock-alert` |
| The missing release of a Product that keeps its Ticket from Resolved | `triangle-alert` |
| The other statuses of a milestone: done, pending, not applicable, not observed (Track Milestones); an observation never made (Other Values) | `circle-check`, `circle`, `circle-minus`, `circle-dashed` |
| The `missing` status of a source of a CVE, an attempt that found nothing (Other Values) | `circle` |
| The state of a request: in progress, accepted, failed (Other Values) | `git-pull-request`, `git-merge`, `git-pull-request-closed` |
| A confidential Ticket, and the action that makes a Ticket confidential | `lock` |
| Make a confidential Ticket non-confidential | `lock-open` |
| A priority override, an eligibility set by hand, and the actions that set them by hand | `user-pen` |
| Set the severity of a Ticket by hand, as the kind CVE and CVSS of the timeline, which holds its changes, does | `gauge` |
| Return a value set by hand to its automatic value, such as the eligibility of a Product | `rotate-ccw` |
| The maintainers of a package: one, several, none | `user-round`, `users-round`, `user-round-x` |
| The access grants of a confidential Ticket | `user-round-key` |
| Change a field of a record in place, edit a row of a table | `pencil` |
| The default CVSS version | `star` |
| Delete a row of a table | `trash` |
| Revoke an API key | `circle-x` |
| The other actions of a record within a part, such as a package | `ellipsis` |
| Exclude a record | `ban` |
| Restore an excluded record | `undo-2` |
| Refetch | `refresh-cw` |
| Mark a record as a duplicate of another, and revert it | `merge`, `split` |
| Ignore a record, such as a Ticket, and reopen a record that is not worked, such as an ignored Ticket | `circle-pause`, `circle-play` |
| Rerun a workflow of Sentinel from its beginning, such as the convergence of a Ticket | `list-restart` |
| A recorded action without an actor | The Sentinel mark, which is not a Lucide icon (Representation of a User) |
| Loading, busy, an operation in progress (Other Values) | `loader-circle` |
| A Ticket status, a milestone status, a status of a source of a CVE, a state of a request, or an event type that the pinned contract does not list | `circle-question-mark` |
| Copy | `copy` |
| A link to another site | `external-link` |
| The kinds of event of the timeline of a Ticket: Status, Assignment, Packages, CVE and CVSS, Priority, Confidentiality, References, Title and description | `circle-dot`, `user-check`, `package`, `gauge`, `flag`, `eye-off`, `link`, `letter-text` |
| The kinds of event of the identity audit log of a user: Account, Roles, Profile, API keys | `circle-user-round`, `shield-user`, `id-card`, `key-round` |
| Edit the profile and edit the roles of a user, as the kinds Profile and Roles of the identity audit log do | `id-card`, `shield-user` |
| Reset the password of a user, unlock a user | `rectangle-ellipsis`, `lock-keyhole-open` |
| Deactivate and reactivate a user | `power-off`, `power` |
| Show the characters of a password, and hide them again | `eye`, `eye-off` |

A need that the table does not list takes the Lucide icon that names it best,
and the change adds its row.

### Sentinel Mark

The Sentinel mark is the icon of the product name, the favicon of every page,
and the picture of a recorded action without an actor (Representation of a
User). It is drawn after Sentinel's logo, a shield whose outline two cuts open
into an S (Sentinel `.github/assets/logo.svg`), in the style of Lucide, so
that it sits with the icons around it.

- It is one line on Lucide's 24-unit grid, with Lucide's stroke of 2 and
  round ends and joins, the path
  `M20 8V4.5C17.5 5 14 4.5 12 2C10 4.5 6.5 5 4 4.5V9.5L19.5 13.5C18 18.5 16.16 20.55 12 22C8.61 20.82 6.77 19.24 5.39 16`.
  From the right side, it runs over the shoulders and the peak of the shield,
  down the left side, across the shield in a diagonal, and around its lower
  half. The right side ends above the diagonal, and the lower half short of
  the left side: these two openings, the only parts that break the symmetry
  of the shield, make the S.
- In the page it follows the rules of the other icons (Icon Set), in the
  color of the text, or at the size and in the color that Representation of a
  User gives it for an action without an actor.
- As the favicon it has a stroke of 2.5, because the browser shows it alone at
  16 px, where a stroke of 2 draws a line thinner than 1.5 px. It is drawn in
  `#213661`, the lighter blue of Sentinel's logo, and, when the browser
  reports a preference for a dark color scheme, in `#E6EDF3`, taken from the
  `fg` of the dark theme. The browser shows the favicon in its own tabs,
  whose colors follow its color scheme rather than the theme of the UI
  (`docs/behaviors.md`, Preferences), and no single color stands out on both
  light and dark tabs. These two colors are the favicon's own, outside the
  tokens (Principles).

## Focus and Motion

- **Focus ring:** a 2 px line in `focus`, 2 px outside the element and
  following its radius, or inside it for an element whose edges would cut
  it: a row or a cell of a table (Tables), a table that holds the focus
  itself, as when a read removed its last row (`docs/behaviors.md`,
  Accessibility, Focus after an action), a menu item (Menus, Popovers, and
  Tooltips), a menu that holds the focus itself, as when a read removed the
  item that held it, a segment of a segmented control, in `on-accent` on
  the chosen one (Forms), the main content after the link that skips to it
  (Main Content), the sidebar opened over the content (Sidebar), and a
  message of the message area that holds the focus itself, as after F6
  (`docs/behaviors.md`, Accessibility, Keyboard). It shows on keyboard
  focus, and no element removes it (`docs/behaviors.md`, Accessibility).
- **Motion:** only loading indicators, the mark of an operation in progress,
  and the line of the time left of a message move: the spinner turns and the
  progress bar runs (Loading), and so does the mark of an operation that a
  screen follows by reading it again, such as the pending fetch of a source
  (Other Values), and the line of the time left of a message that goes on
  its own shortens (Messages). When the browser reports a preference for
  reduced motion, they stand still. Menus, popovers, dialogs, tooltips, and
  the sidebar appear and change at once.

## Page Layout

### Sidebar

The sidebar holds the navigation of the screens that `docs/screen-map.md`
(Sidebar) gives one. It runs along the left edge of the window, the full
height, on `sidebar`, with a `border` line on its right edge, and
stays in place while the content scrolls. When the window is shorter than
the sidebar, the sidebar scrolls within itself.

**One axis.** The pictures of the sidebar, the Sentinel mark, the icons, and
the avatar, are centered on one vertical axis, 28 px from its left edge, the
middle of the collapsed sidebar, and every part keeps its height and place in
both states. Collapsing or expanding the sidebar only changes its width, hides
or shows the names, and swaps the number of an entry for its dot, so that
nothing that stays moves. The axis decides where each picture sits inside its
part, before the spacing grid (Spacing and Sizes): an 18 px icon sits 11 px
into its entry, and the 20 px mark 10 px into its link.

**Expanded, 216 px wide,** from top to bottom:

- the product name, a link to the landing: the Sentinel mark at 20 px and
  "Sentinel" in `text-16`, weight 600, in a row 56 px high;
- the navigation entries, 36 px high with 8 px margins and a 6 px radius:
  the icon at 18 px on the axis and the name in `text-15`, in `fg-muted`, on
  `sidebar-active` under the pointer. The current entry has the
  `sidebar-active` background, its name in `fg` at weight 600, its icon in
  `link`, and a 3 px bar in `link` along its left edge. An entry with a
  number, such as the pending work of My packages (`docs/screen-map.md`,
  Sidebar), ends with it, 8 px after its name: a round box 20 px high and at
  least 20 px wide, with 6 px of side padding, on `info-soft`, holding the
  number in `text-12`, weight 600, `info-on-soft`, with tabular figures and
  the thousands grouped (`docs/behaviors.md`, Style). The number belongs to
  the entry's accessible name, which is the name followed by the number and
  the kind of work, such as "My packages, 2 pending";
- at the bottom, the collapse button: `panel-left-close` at 18 px in a 32 px
  target on the axis, without a visible label, named "Collapse navigation",
  which its tooltip shows; and
- below a `border` line, the account button, 44 px high: the signed-in user's
  avatar at the medium size on the axis, the display name at weight 500, cut
  with an ellipsis when it is longer than its place, followed by its labels,
  as Representation of a User shows them, and `chevrons-up-down` at 16 px in
  `fg-muted`. It opens the account menu.

**Collapsed, 56 px wide,** the same parts at the same places, each row
narrowed to 40 px around the axis, without their names, while the toggle
keeps its 32 px target: the product name as the Sentinel mark, named
"Sentinel"; each entry as its icon, named by its entry, the current one with
the `sidebar-active` background, its icon in `link`, and the 3 px bar along
its left edge, and an entry with a number with a dot of 8 px in `info-icon`
in place of the number, centered on the upper right corner of its icon,
inside a 2 px ring in the background of the entry, so that the dot stands
apart from the icon's lines, while the accessible name and the tooltip state
the number, such as "My packages, 2 pending"; the expand button,
`panel-left-open`, named "Expand navigation"; and the account button as the
avatar alone, the compact form of the user.
Each shows its name in a tooltip to its right, on hover and on keyboard
focus; in the expanded sidebar, where the names show, only the collapse
button has a tooltip.

**Over the content:** below the breakpoint, the expand button opens the
expanded sidebar over the content, on `overlay`, with a shadow; its collapse
button is named "Close navigation" there (`docs/screen-map.md`, Sidebar).

### Account Menu

The account menu (`docs/screen-map.md`, Sidebar) opens upward from the
account button, 256 px wide (Menus, Popovers, and Tooltips). It starts with
the signed-in user: the avatar at the medium size, 6 px of space, and two
lines, the display name at weight 600 followed by its labels, and below them
the username, as `@` and the username, such as `@jdoe`, in `text-13`,
`fg-muted`, at weight 400, also when it is the display name
(`docs/behaviors.md`, Representation of a User). The name and the username
wrap where the menu is too narrow, instead of ending with an ellipsis, so
that the menu shows whole the name that the account button cuts. Its items
follow, below a `border` line and separated by `border` lines into four
groups: Account and API keys (`docs/screen-map.md`, Sidebar); the section
Theme (`docs/behaviors.md`, Preferences), with its heading in `text-12`,
weight 500, `fg-muted`, and the items System, Light, and Dark, of which the
selected one ends with `check`; Guides, an item that leads to another site
(Menus, Popovers, and Tooltips), and About Sentinel (`docs/screen-map.md`,
Sidebar); and Sign out, an ordinary item.

About Sentinel opens, once the menu has closed, a dialog at most 400 px wide
(Dialogs), titled "About Sentinel": the versions as a description list whose
terms take the width of the longest one (Detail Screens), Sentinel Aura and
Sentinel, each version a link to another site (Buttons and Links); a
`border` line, with 12 px of space above and below it; Report a problem, a
link to another site on a line of its own, underlined under the pointer and
on focus as a link in a list, and 4 px below it its description in
`text-14`, `fg-muted`; and Close, a secondary button. While the version of
Sentinel loads, the loading indicator takes its place (Loading), and its
error shows there as in place of a part (Errors in Place of Content). Close
and Escape close the dialog, and the focus returns to the account button.

While Sign out is in progress, its item is busy, with the description
"Signing out" (Menus, Popovers, and Tooltips); when it fails, the menu
closes, and the message area shows its error (`docs/behaviors.md`, Where
Errors Appear), which also closes the sidebar opened over the content
(`docs/screen-map.md`, Sidebar).

### Main Content

- The main content fills the width beside the sidebar, on `canvas`, with
  24 px of space at its top and sides. It has no maximum width: lists use the
  whole width, and forms and long texts set their own (Forms).
- The message area floats over the content at the bottom of the window, so
  that a message that appears or goes moves nothing of the screen
  (`docs/behaviors.md`, Outcome of a Change): its bottom 24 px above the
  bottom of the window, its start 24 px from the start of the main content,
  beside the sidebar, at most 400 px wide, or as wide as the main content
  inside its space where that is narrower. Its messages stack in it, 8 px
  apart, as Messages describes them, the newest at the top, so that a new
  message comes above those that show and moves none of them; a message
  that goes moves only the newer ones above it down into its place. It takes
  at most a third of the window's height, beyond which its messages scroll
  within it; a message that appears then scrolls the area to its top, so
  that it shows, unless the pointer hovers over the area or the focus is in
  it, so that what the user reads or is about to press there stays where it
  is. Without a message, the area does not show.
- The message area shows above the content, the compact heading of a detail
  screen included, and below a tooltip, a popover, a menu, and a dialog, such
  as the sidebar opened over the content; a popover, a menu, or a dialog
  keeps it out of reach while it is open, as it keeps the rest of the page.
  Like them, it has no place among the parts of the screen: it comes last in
  the order of the page, after the content of the screen, and F6 reaches it
  from anywhere in the page (`docs/behaviors.md`, Accessibility, Keyboard).
  Assistive technologies name it "Messages".
- Once the message area has shown a message, the main content keeps room at
  its end, until another screen opens, as high as the area, with the 24 px
  below it, has been at its highest, so that the end of the page can scroll
  above the area, and its last elements, which the area would otherwise hide
  entirely, can take the focus in view (WCAG 2.2, 2.4.11 Focus Not Obscured
  (Minimum)); the room grows with the area and does not shrink when a
  message goes, so that a message that goes at the end of the page moves
  nothing either. The window keeps the room of its scrollbar also while the
  page does not scroll, so that a page that the room makes scroll keeps its
  width. The window scrolls above the area an element that takes the focus
  as the browser scrolls it into view, as from the keyboard, and the target
  of an anchor of the page; an element that the UI focuses without
  scrolling, such as the button of a menu to which React Aria returns the
  focus, scrolls out from under the area when the area hides it entirely
  (WCAG 2.2, 2.4.11 Focus Not Obscured (Minimum)); and the focus of an
  element of the area itself leaves the page where it is
  (`docs/behaviors.md`, Accessibility, Keyboard).
- A URL with an anchor shows its target once every part of the screen, or of
  its tab, shows its data or its error, unless the user has scrolled
  meanwhile, so that a part that arrives later does not move the target out
  of view. A screen whose record lacks the target of an anchor shows its
  top.
- The heading row holds the level-one heading of the screen in `text-20`,
  weight 600, then what accompanies it, such as the attention summary, and
  the main action of the screen at its end. It wraps when the width runs
  short.
- Running text, such as a CVE description, is at most 720 px wide. A word or
  an address longer than its place, such as a URL, breaks where it must. A
  text is cut to its place, with an ellipsis, only in a table cell, in a
  user's name (Tables; Representation of a User), and, where a screen
  document states it, in the description of a record on its detail screen,
  such as that of a CVE, in the description of a record in a table whose
  records have no screen of their own, such as a reference of a Ticket
  (Tables), and in a long field of the details of a popover, such as the
  scope of a CNA (Menus, Popovers, and Tooltips): the text shows its first
  four lines, the last ending with an ellipsis, and below them Show more, a
  button in `link`, `text-14`, weight 500, which shows the text whole and
  becomes Show less. Assistive technologies read the text whole, and Show
  more states whether it is expanded. Such a text keeps its line breaks, and
  a run of spaces shows as one; it shows as written, as plain text, Markdown
  included, since the UI interprets no text of the API (`docs/behaviors.md`,
  Links to Other Sites, No address in a text; `docs/conventions.md`, No Raw
  HTML Injection).
- In every layout, the order of the page, which the keyboard and assistive
  technologies follow, is the order on the screen: no layout moves a part to
  another place with CSS alone (`docs/behaviors.md`, Accessibility; WCAG 2.2,
  1.3.2 Meaningful Sequence; 2.4.3 Focus Order). The message area, which
  floats over the content, comes last (above).
- At a width of 320 CSS pixels, which is a window of 1280 px at a zoom of
  400 %, the collapsed sidebar and the content fit side by side: rows of
  controls wrap, and tables scroll within their frame (`docs/behaviors.md`,
  Accessibility).
- A screen other than Sign in that has no sidebar, such as the error of the
  first read of the signed-in user (`docs/screen-map.md`, Sidebar), shows in
  the column of the Sign In Page.
- The link that skips to the main content (`docs/behaviors.md`,
  Accessibility), "Skip to main content", shows only while it has the focus,
  at the top left of the window over the sidebar, as a primary button.

### Sign In Page

Sign in has no sidebar. A column at most 400 px wide, centered on `canvas`,
holds the product name, as in the sidebar but in `text-20` with the Sentinel
mark at 24 px, centered and not a link, and 24 px below it a card (`surface`,
`border`, 8 px radius, 24 px padding) with the level-one heading "Sign in",
the information of an expired session as an `info` message
(`docs/behaviors.md`, Session Expiration Message), and the form (Forms),
16 px apart. Another screen in this column, such as the error of the first
read of the signed-in user (Main Content), shows in the card in the same way.

## Values

### Severity

The resolved severity of a Ticket or a CVE is `critical`, `high`, `medium`,
`low`, `none`, or `null` when no assessment resolves it (Sentinel
`docs/features/tickets/tickets.md`, Severity Resolution; Sentinel
`docs/features/tickets/cvss-scoring.md`, Unified CVE Severity).

- A known severity shows as a dot of 8 px in its mark (Severity Marks)
  followed, 6 px later, by its name in `fg`: Critical, High, Medium, Low, or
  None.
- `null` is an absent value (`docs/behaviors.md`, Absent Values).
- A value that the pinned contract does not list shows as received, in
  `fg`, 6 px after a hollow dot of 8 px with a 1 px edge in `neutral-icon`
  (`docs/behaviors.md`, Unknown Values).
- In either form, the name stands on the baseline of the text around it, and
  the dot is centered on the line.
- The severity of one CVSS assessment, by the scale of its version, is not
  the resolved severity (Sentinel `docs/features/tickets/cvss-scoring.md`,
  Core Distinctions; Version-Specific Assessment Severity), but it has the
  same values, and shows in the same way. Where a score that a form shows
  stands for no score yet, such as "0.0" before every metric of a vector is
  chosen, the score and the name None are in `fg-muted`, and assistive
  technologies read the reason instead.

### Priority

The effective priority of a Ticket is `p1` to `p4`, or `null` while it is not
yet prioritizable: its priority override when one is set, and its automatic
priority otherwise (Sentinel `docs/features/tickets/ticket-priority.md`,
Priority Levels; Persistence and Effective Priority). Only P1 is red, so that
the Tickets to remediate at once stand out among many.

- P1 shows as a square mark of 14 px in `danger-solid` with an exclamation
  mark in `on-danger-solid`, followed, 6 px later, by "P1" in `fg` at weight
  600.
- P2, P3, and P4 show as a mark of 14 px of three rising bars, of which the
  first three, two, or one are filled in `fg-muted` and the others in
  `border`, followed, 6 px later, by the level in `fg-muted`.
- An effective priority that is an override, a Ticket whose
  `priority_override` is set, ends with `user-pen` at 14 px in `fg-muted`,
  4 px after the level, so that an override stands out among the automatic
  priorities, and assistive technologies read ", override" after the level,
  as "P1, override".
- `null` is an absent value. A value that the pinned contract does not list
  shows as received, in `fg`, without a mark.

The marks, in a box of 14 by 14 units:

| Mark | Shapes |
|---|---|
| P1 | A square from (0, 0) to (14, 14) with a corner radius of 3; a line from (7, 3.2) to (7, 7.6), 1.8 wide with round ends; a dot of radius 1 at (7, 10.4) |
| Bars | Three bars 3 wide with a corner radius of 0.8, standing on the line y = 13: at x = 1, 4 high; at x = 5.5, 7.5 high; at x = 10, 11 high |

**Explanation.** Where a screen document gives the priority of a Ticket its
explanation, such as the Ticket list in its rows, the priority is a button
that opens the explanation in a popover. The explanation states whether the
effective priority is automatic or an override, what the automatic priority
is based on, and who set an override and when, from the fields of the Ticket
alone: `priority`, `priority_automatic`, `priority_override`,
`priority_override_by`, `priority_override_at`, and
`priority_automatic_basis` (Sentinel `docs/features/tickets/tickets.md`,
PriorityBasis; PriorityEvidence; TicketSummary; Sentinel
`docs/features/tickets/ticket-priority.md`, Persistence and Effective
Priority; Automatic Priority Basis; API Surface). It needs no copy of the
Decision Table or of the threshold of the EPSS percentile, which Sentinel
states for itself. Who set an override and when lets the reader judge
whether it still holds, such as an override set before the evidence that
raised the automatic priority, which an override hides without an audit
event (Sentinel `docs/features/tickets/ticket-priority.md`,
`refresh_priority_auto()`).

- The priority shows as above in a box 24 px high and at least 24 px wide,
  with 4 px of side padding and a 4 px radius, on `neutral-soft` while the
  pointer is over the button and while the popover is open, with the focus
  ring around the box. A click, a tap, Enter, or Space on the button opens the
  popover, so that it works on a touch screen too, and the popover stays until
  the user closes it. The button is the box, except in a table, where it is
  the whole cell of the priority, so that the cell, which takes the focus in
  turn as the arrow keys move in the table, holds no smaller target beside it
  (WCAG 2.2, 2.5.8 Target Size (Minimum)).
- The popover (Menus, Popovers, and Tooltips) is 288 px wide, with 16 px of
  padding, in `text-14`. It opens below the priority, aligned to its start,
  or above it where the window has no room below, and moves toward the start
  where it would pass the end of the window; its content scrolls within it in
  a window shorter than it is. It holds no control: it takes the focus itself
  as it opens, with the focus ring around its content on keyboard focus
  (Focus and Motion), and assistive technologies read it by its title. While
  it is open, the rest of the page is out of reach of the keyboard and of
  assistive technologies. Escape or a click outside closes it, a click
  without acting on what it hits, and either way the focus returns to the
  priority (`docs/behaviors.md`, Accessibility, Dialogs). From top to bottom,
  it holds:
  1. its title, which names it: the effective priority as above, without the
     icon of an override, followed by "· automatic" or "· override", such as
     "P1 · override", in `text-16`, weight 600, which assistive technologies
     read as "P1, override"; or "Not yet prioritizable" for `null`;
  2. a `border` line, 12 px below the title and 12 px above the sections;
  3. the section of the basis, "Based on" for an automatic priority and
     "Automatic priority" for an override, with its heading in `text-12`,
     weight 500, `fg-muted`, and its lines 4 px apart: for an override, the
     automatic priority as above, P1 in red included, so that the P1 that an
     override hides stands out, or "Not yet prioritizable" for `null`; then
     "Severity" in `fg-muted`, followed by the severity of the basis as
     Severity shows it; then "Exploitation" in `fg-muted`, followed by the
     exploitation level: KEV, Active, Likely, or Unknown;
  4. 12 px below, the section "Evidence", in the same style: a line for each
     piece of deciding evidence, in the order of the basis, "Listed in CISA
     KEV on 9 Oct 2026" with the date of the entry (`docs/behaviors.md`,
     Dates and Times, Display), "SSVC exploitation PoC" or "SSVC exploitation
     Active", and "EPSS percentile 0.97", the percentile cut to two decimals,
     so that it never shows more than its value. Without evidence, the line
     "No evidence." in `fg-muted` (Empty States); and
  5. for an override, a `border` line 12 px below the evidence and, 12 px
     below the line, two lines 4 px apart in `text-13` that state who set it
     and when, as Sentinel records them (Sentinel
     `docs/features/tickets/ticket-priority.md`, Persistence and Effective
     Priority): "Override set by" in `fg-muted`, followed by the user in the
     name form, without the username, its name wrapping instead of ending
     with an ellipsis, since nothing else in the explanation shows it whole
     (Representation of a User); and "Override set on" in `fg-muted`,
     followed by the date and time at which they set it (`docs/behaviors.md`,
     Dates and Times, Display). The name and the date are in `fg`, except an
     inactive user's name, and each value starts after its label, aligned
     with it on its first line, and wraps in the room that the label leaves,
     so that the label stays whole. They come last, as details of the
     override rather than of what the priority is based on, right below the
     evidence, such as the date of a CISA KEV entry, with which the reader
     compares them; their labels name the override, since the title is far
     above them. The user is the setter's current profile, so a user
     deactivated since shows as inactive (Sentinel `docs/api-spec.md`, User
     References in Responses). A value that is absent shows as an absent
     value, never as "System": no system task sets an override (Sentinel
     `docs/features/tickets/ticket-priority.md`, Manual Override;
     `docs/behaviors.md`, Absent Values; Representation of a User). An
     automatic priority has neither the line nor the two lines.
- Where a screen document shows the automatic priority and what it is based on
  in a dialog, such as that of a priority override, the dialog shows them as
  the explanation shows them beside an override, from its section of the
  basis to its section of the evidence, in a box on `surface` with a `border`
  line, an 8 px radius, and 12 px by 16 px of padding, in `text-14`, as wide
  as the form, their headings one level below the title of the dialog.
- An exploitation level or an SSVC value that the pinned contract does not
  list shows as received, as a level and a severity do (above; Severity), and
  a piece of evidence of a kind that it does not list shows its kind as
  received, without its value, whose meaning depends on the kind
  (`docs/behaviors.md`, Unknown Values).

### Ticket Status

A Ticket status shows as a mark of 16 px followed, 6 px later, by its name in
`fg` (`docs/behaviors.md`, Domain Terms). The mark shows how far the Ticket
has come, and its color tells the active statuses from the inactive ones
(Sentinel `docs/features/tickets/tickets.md`, Statuses; Status Categories):
`info-icon` for New, Analysis, and Analyzed, which are active; among the
inactive ones, `success-icon` for Resolved and `neutral-icon` for Ignored and
Duplicated.

The marks, in a box of 16 by 16 units centered on (8, 8), in the color of the
status; lines are 1.75 wide with round ends and joins, and the lines inside
a disc are in `surface`:

| Status | Shapes |
|---|---|
| New | A circle of radius 6.25, drawn as eight dashes of equal length with round ends, centered on the axes and the diagonals, with gaps of 1.9 between their ends |
| Analysis | A circle of radius 6.25, and the right half of a disc of radius 3.5: the path `M8 8V4.5A3.5 3.5 0 0 1 8 11.5Z` |
| Analyzed | A circle of radius 6.25, and three quarters of a disc of radius 3.5, without its upper-left quarter: the path `M8 8V4.5A3.5 3.5 0 1 1 4.5 8Z` |
| Resolved | A disc of radius 7, and a check: the path `M4.9 8.2 7 10.2l4.1-4.3` |
| Ignored | A disc of radius 7, and a slash: the path `M5.2 10.8 10.8 5.2` |
| Duplicated | A disc of radius 7, and an arrow to the right: the path `M4.6 8h6.1M8.4 5.6 10.8 8l-2.4 2.4` |

A status that the pinned contract does not list shows as received, in `fg`,
6 px after `circle-question-mark` at 16 px in `neutral-icon`.

### Ticket Title

The title that names a Ticket is its own `title` when it has one, otherwise
the title of its CVE, `cve.title`, and its description is its own
`description`, otherwise that of its CVE (Sentinel
`docs/features/tickets/tickets.md`, Title and Description, Precedence).

- Every place that names a Ticket by a title or shows its description shows
  this one text, as plain text, without saying whose it is: a screen that
  shows the Ticket's own title or description does not show the CVE's in
  another place. A form in which a user writes the Ticket's own text says
  that it takes the place of the CVE's, and may show the CVE's text beside
  its field, where the user chooses between the two (Forms).
- Without either text, the title is an absent value (`docs/behaviors.md`,
  Absent Values): an en dash in a table cell, the word that the screen
  document gives it elsewhere, such as "No title" as a heading, and nothing
  in a line that joins other values, such as the second line of an option
  that names a Ticket (Forms).
- A place whose read does not return the Ticket's own title shows no title of
  the Ticket, not that of its CVE either, which may not represent it.

### Deadline Badge

`docs/behaviors.md` (Deadlines) defines the badge, its text, and its color.
It is 24 px high, with a 4 px radius and 8 px of side padding, in `text-13`,
weight 500, with tabular figures: the name of the deadline, a space, and the
days. It is green as the `success` tone, yellow as the `warning` tone, and
red as the `danger` tone, with `clock-alert` at 12 px in the color of its
text, 4 px before the name of the deadline. A current phase that the pinned
contract does not list shows in the same shape in the `neutral` tone,
without an icon. Another due date with an overdue milestone status shows
`clock-alert` at 14 px in `danger-icon` before its state
(`docs/behaviors.md`, Deadlines).

### Track Milestones

The milestones of a track, its four phases in their order, Triage,
Submission, UM, and QA, each with its status (Sentinel
`docs/features/tickets/ticket-deadlines.md`, Actors and Phases; Track
Milestones), show as a pipeline: the icon of the status of each phase at
16 px, centered in a round box of 22 px, the boxes joined by lines of 1 px in
`border-strong`, 6 px long.

| Status | Icon |
|---|---|
| `done` | `circle-check` in `success-icon` |
| `overdue` | `clock-alert` in `danger-icon` |
| `pending` | `circle` in `neutral-icon` |
| `not_applicable` | `circle-minus` in `neutral-icon` |
| `null`, on a track with due dates: a phase that Sentinel does not observe for the track | `circle-dashed` in `neutral-icon` |
| A value that the pinned contract does not list | `circle-question-mark` in `neutral-icon` |

- A track without due dates, whose Ticket has no SLA, such as an Ignored or
  Duplicated Ticket, has every milestone `null` and shows no pipeline (same
  document, Null Due Dates; Track Milestones).
- The box of the current phase of the track, its `current_phase`, is in the
  soft background of its tone: `danger-soft` when the phase is overdue, and
  `info-soft` otherwise, where its `circle` is in `info-icon`.
- The pipeline is one button, at least 24 px high, with 4 px of side padding
  and a 4 px radius, on `neutral-soft` under the pointer and while its
  popover is open, with the focus ring around it. Its icons and lines are
  hidden from assistive technologies, and its accessible name states the
  package, the track, and the state of each phase, as Phases words them, such
  as "Phases of fictional-openssl, SUSE:FLES-15-SP7:Update: Triage done;
  Submission overdue by 2 days, current; UM due in 3 days; QA due in 10
  days".
- A click, a tap, Enter, or Space opens Phases, a popover 400 px wide, with
  16 px of padding, in `text-14`, that opens and closes as the explanation of
  a priority does (Priority, Explanation): it takes the focus itself, Escape
  or a click outside closes it, and the focus returns to the pipeline. Its
  title, "Phases", in `text-16`, weight 600, is followed by a `border` line
  with 12 px of space above and below it, then a line for each phase, 10 px
  apart: the icon of its status, as in the pipeline, then, 8 px later, the
  name of the phase, at weight 600 for the current one, followed by " · " and
  its actor in `fg-muted`: Vulnerability analyst, Maintainer, Maintenance
  update team, or QA (same document, Actors and Phases), on a line at least
  24 px high; below the name, in `text-13`, the state of the phase in the
  words of `docs/behaviors.md` (Deadlines), in `danger-on-soft` at weight 500
  when it is overdue and in `fg-muted` otherwise, followed, for a phase with a
  due date, by " · due " and its date and time (`docs/behaviors.md`, Dates and
  Times, Display). The icon of the status starts the line, so the state takes
  no icon of its own (Deadline Badge). A status that the pinned contract does
  not list shows as received (`docs/behaviors.md`, Unknown Values).
- What a screen document adds to a phase, such as the latest request that a
  track has in it, stands at the end of the line of the name of the phase, in
  `text-13`, in a column at least 144 px wide, 12 px or more after the name,
  so that the values of the phases line up and each phase keeps its two
  lines; where the line of a phase is too narrow for both, such as that of
  Submission at 320 CSS px, the value goes below the name, above the state.
  What Phases reads as it opens, such as those requests, loads and fails as
  the details of a popover of a name do (Menus, Popovers, and Tooltips). Tab
  reaches the links and buttons of these values in the order of the phases,
  and Escape first hides a tooltip that shows in Phases, then closes it.
- A screen document states where the pipeline shows, what more Phases holds,
  such as the requests that a track has in a phase, and what of it the
  accessible name of the pipeline states after the state of each phase.

### Confidential Tickets

A confidential Ticket shows `lock` at 14 px in `fg-muted`, 4 px after its
identifier, with the accessible name "Confidential". On its own detail
screen, the heading row follows the lock with the label Confidential
(Labels), which assistive technologies read in place of the name of the lock.

### Labels

- A label names a short state or kind beside a value or a name: Inactive and
  Bot after the name of a user (Representation of a User), Confidential after
  the lock of a confidential Ticket in the heading row of its detail screen
  (Confidential Tickets), a role of a user (Representation of a User, Roles),
  and, as a screen document states them, such as Excluded, EOL, Disabled, Not
  eligible, or a type of a CNA. It is in `text-12`, weight 500, `fg-muted`,
  with a 1 px `border-strong` boundary, a 4 px radius, and 4 px of side
  padding, 6 px after what it follows, or at the end of the first line of a
  source of a CVE (Other Values); a second label follows the first, 6 px
  later. A value made of labels alone, such as the roles of a user or the
  types of a CNA, is a list of them, whose labels wrap to the next line, 4 px
  below, and a label wider than the value wraps its text within its boundary.
  Its text carries its meaning, and assistive technologies read it as text.
- A label that tells the signed-in user that a record waits for them, such as
  the label of a track of a package tree that waits for their submission
  (`docs/screen-map.md`, Areas and Screens), is 20 px high, in `text-12`,
  weight 500, `info-on-soft` on `info-soft`, without a boundary, with 6 px of
  side padding and a 4 px radius; its record has a bar of 3 px in `link` along
  its left edge, as the current entry of the sidebar has (Sidebar).

### Other Values

- Every other value of a response enum shows as its name, in `fg`, without a
  mark (`docs/behaviors.md`, Domain Terms), or as a label where this document
  states it, such as a role of a user (Representation of a User, Roles).
- A screen document that marks the values of another enum, such as the status
  of a fetcher run, gives each value the tone of its meaning (Tones) and shows
  it as Severity does: a dot of 8 px in its `{tone}-icon` followed by its
  name. A value that the pinned contract does not list shows as Severity
  shows one (`docs/behaviors.md`, Unknown Values). Red, the `danger` tone, is
  kept for failure, lateness, and errors (Principles). A value that names an
  operation in progress, which the screen follows by reading it again, such
  as the `pending` fetch of a source of a CVE, has the `info` tone and shows
  `loader-circle` at 12 px in `info-icon`, turning, in place of its dot
  (Focus and Motion). A value that names an observation never made, such as
  the `not_attempted` status of a source, shows `circle-dashed` at 12 px in
  `neutral-icon` in place of its dot, as a phase that Sentinel does not
  observe does (Track Milestones), so that it is not taken for a value that
  the pinned contract does not list.
- The status of a source of a CVE shows its mark alone, without its name,
  centered in a place of 24 px at the start of the line of the source, 8 px
  before the name of the source; assistive technologies read the name of the
  status, in place of the mark, after the name of the source. Its marks: a
  dot of 10 px in `success-icon` for `success` and in `danger-icon` for
  `failure`; and, at 12 px, `circle` in `neutral-icon` for `missing`, an
  attempt that found nothing, the marks of `pending` and `not_attempted`
  above, and `circle-question-mark` in `neutral-icon` for a status that the
  pinned contract does not list, and assistive technologies read the value
  as received (`docs/behaviors.md`, Unknown Values). Color is not alone
  between the two dots (Principles): Sentinel records the start of a failure
  streak with every failure (Sentinel `docs/features/tickets/cve-service.md`,
  CVESource Management), which a `failure` always shows below the name of
  its source, and a `success` never does. For a user who can refetch the
  source, the same place holds the icon button of its refetch, of 24 px with
  `refresh-cw` at 14 px (Buttons and Links), which takes the place of the
  mark while the button has the focus, while it is busy, and while the
  pointer is over the line of the source, which itself does not respond to a
  press, until Escape brings the mark back while the pointer stays there
  (WCAG 2.2, 1.4.13 Content on Hover or Focus). Otherwise the button is
  transparent, a press of the pointer does not reach it, and it stays in the
  order of the focus and for assistive technologies. Where the primary
  pointer does not hover, such as on a touch screen, a tap neither shows the
  button nor reaches it.
- The state of a request that a link leads to on another site, such as a
  submission request of a track in IBS, shows as a mark alone, at 14 px,
  4 px before the link, in the place of its name, so that the requests of a
  column stay short (Track Milestones): `git-pull-request` in `info-icon`
  for a request in progress, `git-merge` in `success-icon` for an accepted
  one, and `git-pull-request-closed` in `danger-icon` for one that failed,
  such as a declined or a superseded request, so that an analyst sees at once
  that the latest request was stopped; its screen document gives each state
  its mark. A state that the pinned contract does not list shows
  `circle-question-mark` in `neutral-icon`. The tooltip of the link states
  the state, by its name or as received, and assistive technologies read it
  after the text of the link, such as "SR 900001, Review"
  (`docs/behaviors.md`, Unknown Values). The other requests follow as "+N",
  6 px after the link, whose tooltip lists each request with its state, as
  the "+N" of a cell lists its values (Tables).
- An absent value shows as an en dash, "–", in `fg-muted`, read as "Not
  set", or as the word that names the absence precisely, also in `fg-muted`
  (`docs/behaviors.md`, Absent Values).
- The count of a view follows its label in `fg-muted`. A number of the
  attention summary is at weight 600, in `danger-on-soft` when it is above
  zero and in `fg` at zero, followed by its label in `fg-muted`. While a
  count loads, its label shows alone, and a count that is not available
  (`docs/behaviors.md`, Where Errors Appear) shows an en dash in `fg-muted`
  in place of its number.

## Interface Patterns

### Buttons and Links

| Variant | Appearance | Use |
|---|---|---|
| Primary | `accent` fill, `on-accent` text, `accent-hover` under the pointer | The main action of a screen, a form, or a dialog; one per screen part |
| Secondary | `surface` fill, `border-strong` boundary, `fg` text, `surface-hover` under the pointer | Other actions, and Cancel in a dialog |
| Quiet | No fill or boundary, `fg` text, `surface-hover` under the pointer | Cancel in a form, Clear filters (Lists), and, in the heading of a section of a detail screen, Refetch all of the sources of a CVE and the access grants of a Ticket |
| Danger | `danger-solid` fill, `on-danger-solid` text, `danger-solid-hover` under the pointer | The button that confirms an action that cannot be undone, that ends another person's access, or that discards input (`docs/behaviors.md`, Confirmation); a confirmed change of a fetcher uses Primary |
| Icon | A quiet button with an icon alone, named by its accessible name and its tooltip | Compact actions, such as dismiss and the sidebar buttons |

- Buttons have a 6 px radius, 12 px of side padding, or 16 px at a height
  of 40 px, their label at weight 500, and their icon at 16 px before the
  label; Next has its chevron after it, and so has a button that opens a
  menu, such as Actions, its `chevron-down`. They are 32 px high in the toolbar
  and pagination of a list and in the heading of a part of a detail screen
  (Detail Screens), 40 px in forms and dialogs, and 36 px elsewhere, such as
  in the heading row of a screen, in an empty state, and as Try again, unless
  a pattern states its own height.
- A disabled button shows at 60 % opacity. A busy button shows
  `loader-circle` in place of its icon, or before its label, keeps its label,
  and cannot be pressed (`docs/behaviors.md`, Loading).
- A link is in `link`. In running text it is underlined; in a table or a
  list, where it is an identifier, a name, or an address, it is underlined
  under the pointer and on focus. A user who links to their page as a detail
  of another record follows Representation of a User instead, for its color
  and its underline.
- A link to another site (`docs/behaviors.md`, Links to Other Sites) ends
  with `external-link`, 4 px after its text, in `link`, at the size of an
  icon beside that text (Icon Set), such as 14 px in a table, unless a pattern
  states its own, such as a count of a list (Lists). The icon is
  hidden from assistive technologies, because the accessible name of the link
  states that it leads to another site, and it stays on the line of the last
  characters of the text when the text wraps. An address longer than its
  place follows Main Content and Tables.

### Lists

A list screen, such as the Ticket list, shows from top to bottom:

1. The heading row (Main Content): the heading; its companions, 16 px after
   it, such as the counts of the attention summary as links 32 px high and
   8 px apart, on `surface` with a `border` line and a 6 px radius, each the
   number followed by its label in `text-14`, with `surface-hover` under the
   pointer; and the main action as a primary button, such as "Create
   Ticket". A count of what another site lists, such as Bugzilla needinfo
   (`docs/screen-map.md`, Attention Summary), ends with `external-link` at
   14 px in `fg-muted`, 4 px after its label, as an item of a menu that leads
   to another site does (Menus, Popovers, and Tooltips), since a count is
   not a text in `link`. A count that has no web address to lead to, such as
   one whose reads have not returned one yet, shows in the same box, without
   `surface-hover` and without the icon, and is not a link
   (`docs/behaviors.md`, Links to Other Sites). Counts of one kind can form a
   group after the others: a vertical
   line of 1 px in `border`, 20 px high, 12 px from what precedes and follows
   it, then the name of the group in `text-14`, `fg-muted`, 8 px before its
   counts, such as "Overdue". Each count of the group shows only what sets it
   apart, such as "1 Triage". The line and the name are hidden from assistive
   technologies, which read the name of the group after the label of each
   count, as "1 Triage overdue". The group wraps to the next line as a whole,
   where its line stands 4 px after the start of the row, as the line of the
   views does (item 2), and its counts wrap after its name when it is wider
   than its line.
2. The toolbar, 16 px below: the views (`docs/screen-map.md`, Ticket List
   Views) as tabs 32 px high with a `border` line and a 6 px radius, each its
   label followed by its count; the selected tab has a `border-strong`
   boundary, the `neutral-soft` background, and its label at weight 600. The
   line of a group of counts (item 1), without a name, can set the views
   before it apart from the views after it, such as New and Unassigned from
   the other views of `docs/screen-map.md` (Ticket List Views). It is hidden
   from assistive technologies, which perceive the groups through the order
   of the tabs. When the toolbar wraps, it stays before the tab after it,
   also when that tab starts a row, where the line stands 4 px after the
   start of the row. A tab opens when the user clicks it or presses Enter or
   Space, not when the arrow keys move the focus to it. At the end of the
   toolbar come the search field and Filters. No control appears or leaves
   there as the user refines the list, so that Filters, which ends the
   toolbar, and its popover keep their place while the user checks one
   filter after another: only Filters widens toward the start with its
   number, which moves it to the next row only where its row has no room
   left for the number. The popover of Filters clears the filters, and the
   empty state of a list whose records do not match clears the search and
   the filters, and keeps the view and the sorting of the list (Empty
   States). On a tab of a detail screen, whose panel has no
   heading, the action that adds an item to its list, such as Add reference,
   starts the controls at the end of the toolbar, before Filters, as a
   secondary button 32 px high, so that Filters stays last. Such a
   toolbar can start with a line in `text-14`, `fg-muted`, at most as wide as
   running text (Main Content), that says what the tab shows, such as where
   its data comes from: it takes the room that the controls leave, at least
   240 px, or the whole row where that is narrower, and wraps rather than
   moving a control to another row. The tabs and the controls are 8 px
   apart. When the width runs short, the toolbar wraps one control at a
   time, the last first, and a row of controls keeps them at its end, so
   that Filters, which its number widens, moves no other control to another
   row.
   - The search field, 224 px wide and 32 px high (Forms), has the
     placeholder "Search {records}", such as "Search Tickets", which is also
     its accessible name, and takes at most the longest term that the API
     accepts, also where the screen searches itself a list that it reads
     whole, such as the affected versions of a CVE. Enter applies the term
     that the user typed, without its surrounding whitespace, or removes the
     search when the field is empty. Its clear button, an icon button with
     `x` named "Clear search", and Escape empty the field and remove the
     search that applies. A typed term that is not applied returns to the
     applied one when the focus leaves the field.
   - Filters is a secondary button 32 px high with `list-filter`. While
     filters apply, their number follows its label in `fg-muted`, which
     assistive technologies read as "2 applied". It opens below it, aligned
     to its end, a popover named "Filters", at most 448 px wide (Menus,
     Popovers, and Tooltips), with the filter fields 16 px apart. Its first
     field takes the focus as it opens, and its content scrolls within it in
     a window shorter than it is. Escape or a click outside closes it, and the
     focus returns to Filters (`docs/behaviors.md`, Accessibility, Dialogs).
     While it is open, the list announces what it shows after a change, as
     after any change of its state, and the place of the data the failure of
     its read (`docs/behaviors.md`, Accessibility, Focus after a navigation;
     Announcements).
   - A filter applies as soon as its field changes; a combobox, when the user
     chooses an option; and a field that the user types into, such as a text
     or a date field, when the user presses Enter, or a date field when the
     user chooses a day of its calendar (Forms), which in either field of a
     range, such as two dates, applies both. A date of the URL that its field
     does not take, which the user did not change, applies again as it is. A
     typed value that is not applied
     returns to the applied one when the focus leaves its field, or, for a
     range, both of its fields. A filter whose values the contract lists, such
     as a status, is a group of checkboxes (Forms): its name in `text-12`,
     weight 500, `fg-muted`, and 4 px below it its checkboxes in a row that
     wraps, 16 px apart, each its box then, 6 px later, its label in
     `text-14`, the name of the value with its mark (Values), or with the
     icon of its kind at 14 px in `fg-muted`, such as a kind of event of a
     timeline (Timelines). A filter of one value among a short list that the
     screen reads, such as the actor of the events of a timeline, is a select
     (Forms), and so is a filter whose values the contract lists and that the
     screen sends to an API that filters by one of them alone, such as the
     status of the API keys of a user; a filter of one user among many, such as
     the assignee of the Tickets, a select whose menu holds the combobox of
     users that lists its users at once (Forms); and a range of dates two date
     fields 160 px wide, 12 px apart, each named by its end, such as From and
     To; a select and each date field has its name above it in the style of the
     name of a group of checkboxes, 4 px apart. The calendar of the start also
     disables the days after the applied end, and that of the end the days
     before the applied start, while that other date is a day that its own
     field takes, so that a calendar always enables a day; these are days that
     the fields still take when typed. Enter in a date field that the user
     emptied removes its bound. A range whose start follows its end is not
     applied, and its end shows the error of a field (Forms), "This date is
     before the start."; a typed date outside the days that its field takes
     is not applied either, and its field shows "Enter a date from 8 Nov 2026
     to 12 Nov 2026.", with the first and the last of those days; and a date
     with only some of its parts says so (`docs/behaviors.md`, Dates and
     Times, Input). Each of these errors shows until the user changes either
     date, or until the focus leaves both fields, which return to the applied
     range, as a typed value that is not applied does. The calendar is part
     of its field: the focus in it has not left the field, and Escape closes
     the calendar alone, not Filters.
   - The popover of Filters ends with a `border` line across its content,
     16 px below its last field, and, 12 px below the line, at its end, Clear
     filters, a quiet button 32 px high with `x`, which scroll with the
     fields. Clear filters is always there, so that the popover keeps its
     height as the first filter applies and as the last one goes, and it is
     disabled while no filter applies. It removes the filters, keeps the
     search, the view, and the sorting of the list, and leaves the popover
     open. When it becomes disabled while it holds the focus, as once it
     removed the filters, the focus moves to the first field of the popover,
     so that a keyboard user goes on among the filters rather than from the
     popover itself (`docs/behaviors.md`, Accessibility, Focus after an
     action).
3. The table (Tables), 16 px below.
4. The pagination, 16 px below, at the end of the line, when the list has
   more than one page: the range, such as "1–20 of 25", in `text-14` and
   `fg-muted`, then Previous and Next, the links to their pages, as secondary
   buttons 32 px high. Previous is disabled on the first page, and Next on
   the last; when the one that holds the focus leads to the first or the last
   page, where it is disabled, the focus moves to the other one, so that a
   keyboard user who paged to one end goes back with one key press rather
   than from the top of the screen, where the focus would otherwise go
   (`docs/behaviors.md`, Accessibility, Focus after an action). The
   pagination goes when an error takes the place of the records (Errors in
   Place of Content), and on a page beyond the last the empty state takes
   the place of the rows and of the pagination (`docs/behaviors.md`, Empty
   States).

A change of the search, a filter, or the sorting of a list opens its first
page, as a new entry of the browser history (`docs/screen-map.md`, Browser
History); Previous, Next, and the link to the first page of an empty state
keep the search, the filters, and the sorting.

### Tables

- A table sits in a frame on `surface` with a `border` line and an 8 px
  radius, and scrolls horizontally within it when it is wider than its place
  (`docs/behaviors.md`, Accessibility).
- The header row is 36 px high, on `surface-2`, with the column names in
  `text-13`, weight 500, `fg-muted`. The sorted column shows `arrow-up` or
  `arrow-down` at 14 px after its name.
- The user sorts by a sortable column, which the screen document names, by
  pressing its header, with a click, Enter, or Space. Pressing the header of
  another column sorts by it in its first direction, which the screen
  document states; pressing the header of the column that sorts the rows,
  the screen's default sorting included, reverses the direction. Under the
  pointer, a sortable header is on `surface-hover` with its name in `fg`.
  Assistive technologies read whether and in which direction each sortable
  column sorts the rows.
- Each row is at least 36 px high, in `text-14`, with a `border` line below
  it and `surface-hover` under the pointer, which helps to follow the row.
  Cells have 10 px of side padding, the first and the last 16 px at the outer
  side, and hold one line, centered vertically, unless their text wraps
  (below).
- The first column holds the identifier of the record, as a link at weight
  500 when the record has a screen of its own; it is the only link to the
  record, and the row as a whole is not one.
- The focus ring of a row or a cell is drawn inside it, so that the frame
  does not cut it.
- A cell with several values, such as the packages of a Ticket, shows the
  first, then, 6 px later, "+N", the number of the others, as a button 24 px
  high in `text-13`, weight 500, `neutral-on-soft` on `neutral-soft`, with a
  4 px radius. Its tooltip lists the values, one a line at weight 400, 4 px
  under their count at weight 600, such as "3 packages", so that the count is
  not taken for a value, and its accessible name states the others, such as
  "2 more packages: fictional-curl-mini, fictional-libcurl4". Each names at
  most 10 values, then how many more, such as "and 42 more", so that the
  tooltip of a record with many values fits in the window. The tooltip shows
  how many more as "…and 42 more", in `muted-on-fg` at weight 400 right under
  the values, so that it is not taken for a value either; the ellipsis is
  hidden from assistive technologies.
- A text longer than its column, such as a title, ends with an ellipsis when
  the screen of its record shows it whole, and assistive technologies read it
  whole; in a table whose records have no screen of their own, such as an
  audit log, it wraps, a user's name included, and its row grows, except a
  description that its screen document cuts to its first four lines (Main
  Content).
- A user shows in the full form at the small size (Representation of a
  User).
- The actions on one row, such as Edit and Delete, are icon buttons of 24 px
  at the end of the row, 4 px apart, in a last column whose name, Actions,
  only assistive technologies read. Their icon is at 16 px in `fg-muted`, and
  each is named by its action and the record of its row, such as "Edit SUSE
  assessment v3.1", while its tooltip shows the action alone, such as "Edit"
  (Buttons and Links). They show only to a user who can take them
  (`docs/screen-map.md`, Roles), and Delete asks for confirmation
  (`docs/behaviors.md`, Confirmation).
- The loading indicator, an error in place of the data, and an empty state
  show inside the frame, below the header row. A table within a part of a
  detail screen whose rows come with the read of the part, without pages,
  filters, or sorting of their own, follows the part instead (Detail
  Screens): the loading indicator and an error show in place of the part,
  below its heading, and a part without items shows its short line without
  the table (Loading; Errors in Place of Content; `docs/behaviors.md`, Empty
  States). So does a table that takes a tab of a detail screen and whose rows
  come with one read, without pages, such as the references of a Ticket, in
  place of the table; when none of its rows matches its filters, the empty
  state shows inside the frame, below the header row.
- Rows have no colored marks other than those of their values.

### Timelines

The audit log of one record shows as a timeline where its screen document
states it, such as that of a Ticket, and so do the signed-in user's own
actions on many records, where a user looks for what they did on a day
rather than on a record, such as their actions on Tickets on their own page
(`docs/screen-map.md`, Areas and Screens); the other audit logs are tables
(Tables).

- The events show newest first, grouped by the day of their date in the time
  zone of the browser (`docs/behaviors.md`, Dates and Times, Display): each
  day a heading one level below the heading of the timeline's place, in
  `text-13`, weight 600, `fg-muted`, such as "Sunday, 8 Nov 2026", 16 px
  below the events of the day before, and its events a list 4 px below it.
- Each event is a row: its time, such as "14:10", in `text-13`, `fg-muted`,
  with tabular figures, at the end of a column of 48 px; 12 px later its
  marker, a round box of 24 px; 12 px later its sentence, which wraps. A
  vertical line of 2 px in `border` joins the markers of a day, behind them.
- The marker holds the icon of the kind of the event at 14 px, in `fg`, with
  a 1 px `border-strong` boundary on `surface`: the screen document groups
  the event types into kinds, chooses the icon of each kind, and adds its
  row to Icons by Need, and an event of a type that the pinned contract does
  not list takes `circle-question-mark`. The marker is hidden from assistive
  technologies, which read the sentence.
- The sentence, in `text-14`, starts with its actor in the full form at the
  small size, the name at weight 500 (Representation of a User), except in a
  timeline of the signed-in user's own actions (below), and says
  what the actor did, such as "Alice Smith set fictional-zlib · SUSE:FLFO:16.0
  from Analysis to Affected"; the screen document gives the sentence of each
  event type. The objects of the sentence, such as a package with its track, a
  Product, a reference, or a user, are at weight 500 too, so that the eye
  finds what changed, and its values, such as a status, stay at weight 400.
  A comment that the event carries and that its sentence does not already
  say follows the sentence after " · ", in `fg-muted`, as received. A row
  has 8 px of space above and below it.
- An event without an actor starts with System and the Sentinel mark
  (Representation of a User, No recorded actor), in `text-13` and `fg-muted`,
  with the boundary of its marker in `border` and its icon in `fg-muted`, and
  its row has 4 px of space above and below it, so that the actions of people
  stand out from their automatic consequences. An event of a type that the
  pinned contract does not list shows its type as received
  (`docs/behaviors.md`, Unknown Values).
- A timeline of the signed-in user's own actions names no actor, since
  every event is theirs, and holds no event without one: each sentence
  starts with its verb, with a capital letter, such as "Set fictional-zlib ·
  SUSE:FLFO:16.0 from Analysis to Affected". An event of a type that the pinned
  contract does not list shows its type alone, as received. Within a day,
  each run of consecutive events of one record on the page forms a group,
  so that the events keep their order, under a heading one level below the
  heading of the day, which names the record: its identifier as a link at
  weight 500 in `text-14`, followed by its marks, such as the lock of a
  confidential Ticket (Confidential Tickets), and then by a value that helps
  to recognize it, such as the CVE ID of a Ticket, in `text-13`, `fg-muted`,
  8 px later, or by nothing where the record has none. The heading stands at
  the start of the timeline, as the heading of the day does, 4 px below the
  heading of the day or 12 px below the events of the group before, and its
  events follow 4 px below it, the vertical line joining the markers of the
  group.
- Above the timeline, the toolbar of a list without views: the search field
  and Filters, at the end of its line, as they are in a list;
  below it, the pagination of a list (Lists). The loading indicator, an
  error, and an empty state show in place of the events, as in a list,
  without the frame of a table (Loading; Errors in Place of Content; Empty
  States).

### Detail Screens

- The heading row holds the identifier of the record as the level-one heading,
  followed on the same line by its main values, such as the status, severity,
  and priority of a Ticket, and ends with the screen's actions. The main
  values follow the identifier 16 px apart, the rows 8 px apart where the
  heading row wraps. No column header names them there, so each is named for
  assistive technologies by a term that does not show, such as Severity, and a
  value that is absent shows the word that the screen document gives it, such
  as "Severity not set", rather than a dash, or nothing where the screen
  document leaves it out, such as the CVE ID of a Ticket without a CVE
  (`docs/behaviors.md`, Absent Values). Several actions are one menu, Actions,
  a secondary button that opens them as a menu (Buttons and Links; Menus,
  Popovers, and Tooltips), shown to a user who can take at least one of them
  (`docs/screen-map.md`, Roles), and named with its record for assistive
  technologies, such as "Actions of SNTL-42"; its menu opens below its end,
  as that of the actions of a record within a part does; an action that
  changes one field of the record's description list is the pencil of that
  field instead (below). The row is at least as high as its actions, 36 px,
  or 32 px in the compact heading (below), also for a user to whom they do
  not show and before the record arrives, so that what follows it, such as
  the tabs, keeps its place.
- A screen document can show the parts of a long record one at a time, as
  tabs at paths under the path of the screen (`docs/screen-map.md`, Areas and
  Screens). The tabs follow the heading row, 12 px below it, in a row with a
  `border` line across the width: each its label in `text-14`, `fg-muted`,
  40 px high with 8 px of side padding, 16 px apart; the selected tab is in
  `fg` at weight 600, over a bar of 2 px in `link` along its bottom edge, on
  the line. Where their place is too narrow, the tabs wrap, and the line runs
  under their last row. They show no count, and they show at once, also a tab
  whose content depends on the record, which then says in its place that the
  record has none (`docs/behaviors.md`, Loading; Empty States). They behave
  like the views of a list (Lists): a tab opens when the user clicks it or
  presses Enter or Space, not when the arrow keys move the focus to it, and
  the focus stays on it. Its content follows 24 px below the line, and a
  tab that the user opens shows the start of its content, below the compact
  heading where the page had scrolled past it.
- The fields of the record show as a description list: each term on the line
  of its value, in `text-13`, `fg-muted`, in a column of 104 px, 12 px before
  the value in `text-14`, `fg`, fields 8 px apart; where the list is narrower
  than 280 px, each term stands above its value. A group of fields under one
  term, such as the deadlines of a Ticket, has its term on a line of its own,
  then its fields 4 px apart, their terms in the style of the values, indented
  by 12 px in the column of the terms, or above their values, indented the
  same, where the list is narrower than 280 px. A popover that shows the
  details of a record or of a value uses the same list (Menus, Popovers, and
  Tooltips).
- A field that a user can change shows that user a pencil at the end of its
  line: an icon button of 24 px with `pencil` at 14 px, named by its action,
  such as "Edit assignee", which its tooltip shows. A part whose heading is a
  value of the record, such as the title of a Ticket, has the pencil of that
  value at the end of the line of its heading, in place of the actions of a
  part (below). It opens the control of the
  field in a popover below it, or above it where the window has no room below,
  moved toward the start where it would pass the end of the window, such as a
  search field with the matching users listed below it, in the states of a
  combobox (Forms), whose choice applies at once; or a dialog where the change
  needs more than one choice (Dialogs). The popover is 320 px wide, as the
  popover of a name, with 16 px of padding, as a popover that holds fields, and
  its content scrolls within it in a window shorter than it is (Menus,
  Popovers, and Tooltips). While the change of a popover is in progress, its
  choice and the pencil are busy, and the popover cannot be closed
  (`docs/behaviors.md`, Loading); once Sentinel confirms the change, the
  popover closes, the focus returns to the pencil, and the result is announced
  (`docs/behaviors.md`, Outcome of a Change), and when the change fails, the
  popover stays open with its error, at its field or at its top
  (`docs/behaviors.md`, Where Errors Appear).
- Each part of the record, such as the CVSS assessments of a Ticket, is a
  section on the background of the page, below a `border` line: its
  level-two heading in `text-16`, weight 600, 24 px below the line, with its
  actions at the end of the heading's line, and its content 16 px below the
  heading; the line of the next part is 32 px below the content, and the
  first part has no line of its own. A box within a part, such as a table or
  values set side by side, keeps its frame on `surface`, with a `border` line
  and the radius of its pattern, 6 or 8 px. A part without items shows its
  short line in `fg-muted` (`docs/behaviors.md`, Empty States).
- A group of items within a part, such as a package of a Ticket with its
  tracks, has no frame: its heading row is a band on `neutral-soft`, at least
  32 px high, with a 6 px radius and 12 px of side padding, which holds its
  heading, one level below the heading of its place, such as level three in
  a part or level two in a tab without parts, in `text-15`, weight 600,
  followed by its values and labels, and ends with its actions, which stay
  at the end of its first line where the heading and its values wrap. Its items
  follow 12 px below the band, indented by the 12 px of its padding, and the
  band of the next group is 32 px below them. Its items can be a description
  list, 12 px apart, whose values are lists of lines, such as the sources of
  an affected product with their versions; they can also be lists of their
  own, such as the tracks of a package and their Products. Under the
  pointer, each line of a list whose lines can hold a value at their end,
  such as the status of a version, the affectedness of a track, or the
  release of a Product, is on `surface`, also a line that holds no such
  value, so that the eye follows the line to that value. Its background has
  a 4 px radius and reaches 8 px beyond each side of its text and 2 px above
  and below it, and its text does not move. The value stays beside the
  first line of a line that wraps, unless the screen document moves it to
  the end of the next line.
- A part that hides records, such as the excluded and EOL records of a
  package tree, shows them on request with a switch (Forms). A hidden record
  that shows, and every record within it, is in `fg-muted`, in its texts, its
  names that open a popover included, and, when it is a group, in the heading
  of its band, so that it reads apart from the records that count. A record
  whose own state hides it carries the label of each such state (Labels),
  such as Excluded or EOL, also when the record that holds it is hidden too;
  a record hidden only because of the record that holds it, or of the
  records that it holds, carries none. Its controls with colors of their own,
  such as a select or its menu of actions, keep them.
- A screen document can give a detail screen, or one of its tabs, a side
  column for the fields of the record and short parts, 288 px wide, 32 px
  after the main column, aligned with its top; another tab takes the whole
  width. The side column follows the main column in the order of the page
  (Main Content). Its sections have their level-two heading in `text-14`,
  weight 600, in a row at least 32 px high with their actions at its end,
  their content 10 px below, and a `border` line 16 px below their content
  and 16 px above the next section; the last section has no line.
- The two columns show while the main content, inside its space of 24 px, is
  at least 960 px wide, so that the main column keeps at least 640 px
  (Spacing and Sizes, Breakpoint). Narrower, the screen is one column, in the
  order that its screen document states, such as the fields of the record
  above the parts and the other sections of the side column below them, in
  that order in the page too (Main Content). In one column, each section of
  the side column keeps its look, at the width of the content, and each part
  keeps its own; a `border` line sets the sections of the side column apart
  from the parts above and below them, 16 px below a section's content and
  32 px below a part's content, and the heading of a part follows it 24 px
  below, as it follows the line of a part.
- When the layout changes while the screen is open, as the window, the text
  size, or the sidebar changes, a section whose place in the order of the
  page differs between the layouts, such as the details of a Ticket, moves
  to its new place. While a dialog of such a section is open, the layout
  waits until it closes, so that its input and a change in progress stay;
  the dialog fits the window meanwhile (Dialogs). A popover of such a section
  closes, as on a click outside it, also while its change is in progress,
  whose outcome then shows as that of a change made outside a popover
  (`docs/behaviors.md`, Where Errors Appear), and a control of the section
  whose change is in progress stays busy in its new place
  (`docs/behaviors.md`, Loading). When the element with the focus is in such
  a section, the focus moves to the screen's heading, which comes into view
  (`docs/behaviors.md`, Accessibility, Focus after an action); elsewhere it
  stays where it is, and the page keeps its scroll position as the browser
  adjusts it.
- With two columns, while the page scrolls, the side column stays at the top
  of its place, 24 px below the compact heading, as it starts 24 px below the
  line of the tabs, until the end of the page comes into view, and then
  scrolls with the page to its own end, so that its first
  sections stay beside the parts. When an element of the side column that is
  out of view takes keyboard focus, or is the target of an anchor, the page
  scrolls until it shows, which for the last sections of a side column
  taller than the window can be the end of the page, since the window
  cannot scroll into view an element of a column that sticks (WCAG 2.2,
  2.4.11 Focus Not Obscured (Minimum)); a pointer that focuses
  the control that it presses leaves the page where it is, so that the press
  ends on the control. With one column, the side column scrolls with the
  page.
- On a screen with a side column, while the main content is wide enough for
  two columns, on each of its tabs, also one that takes the whole width, the
  heading row stays at the top of the window once the page has scrolled it
  there, as the compact heading, on `surface` above a `border` line across
  the width, without a shadow (Spacing and Sizes,
  Shadows): 10 px of space, the level-one heading in `text-16` with the main
  values, and the actions as buttons 32 px high, then right below them the
  tabs, 36 px high. Its place in the page keeps the
  height of the heading row and the tabs, so that the content does not move
  when the heading becomes compact or returns. It is the heading row itself,
  not a copy, so the screen keeps one level-one heading, one set of tabs, and
  one menu of actions. While it can stay at the top of the window, the
  window scrolls below it an element that takes the focus as the browser
  scrolls it into view, as from the keyboard, and the target of an anchor
  of the page, while the focus of an element of the heading row itself
  leaves the page where it is (`docs/behaviors.md`, Accessibility,
  Keyboard). Narrower, the heading row scrolls with the page, so that a
  fixed heading takes no room from a narrow window (`docs/behaviors.md`, Accessibility, Reflow and
  text size).

### Forms

- A form is one column, with its fields 12 px apart: at most 448 px wide in
  a page, and in a dialog as wide as the content of the dialog, so that it
  ends where the buttons of the dialog do (Dialogs). A form whose choices
  are many short rows, such as the metrics of a CVSS vector, can hold two
  columns, each as wide as its widest row, the first at the start and the
  second at the end of the form, 40 px apart at least, with its fields 20 px
  apart; where its place is narrower, they are one column, the first above
  the second. Two short fields of which one decides the other, such as the
  CVE ID of a new Ticket and its severity, which a CVE ID disables, can share
  a row in a form of one column: each half the width, 12 px apart, aligned
  at their tops, each with its description and its error below its own
  control; where the form is narrower than 412 px, they are one column, the
  first above the second.
- Each field has its label above it, in `text-15`, weight 500; a field that
  may stay empty adds " (optional)" to its label in `fg-muted`, at weight 400.
  A field that may stay empty only while another field holds a value, such
  as the title of a new Ticket, which a CVE ID can take the place of, adds
  nothing to its label and states the condition in its description; a form
  that holds neither shows its error at that field.
  The control is 40 px high, on `surface`, with a `border-strong` boundary, a
  6 px radius, and 16 px of side padding; its description follows it in
  `text-13` and `fg-muted`.
- A field with an error has a 2 px boundary in `danger-icon`, and its message
  follows the field, after `circle-alert` at 14 px, in `text-13`, weight 500,
  `danger-on-soft` (`docs/behaviors.md`, Where Errors Appear). A record that
  the message names, such as the Ticket that holds a CVE, can be a link in
  the color of the message, underlined, as a link in a message is
  (Messages).
- An error of the whole form shows at its top as a `danger` message, or as a
  `warning` one for a change that Sentinel did not confirm, without a dismiss
  button (Messages).
- The buttons close the form, aligned to its end: Cancel as a quiet button,
  then the action that submits it, primary or danger. A form of one field
  that adds an item to a list that follows it, such as the form of the
  access grants of a Ticket, has its action alone, without Cancel, at the
  end of the line of the field, 8 px after the control and aligned with it,
  the description and the error of the field below the control; where the
  form is narrower than 384 px, the action goes 12 px below the field, at
  the end of the form.
- Other controls follow the field: a multi-line field is at least 88 px
  high, three lines of text; a select is a field-like button that ends with
  `chevron-down` and opens its options as a menu below it, at least as wide
  as it, its groups of options separated by `border` lines, and shows the
  chosen option as the option shows, except a user or System (below); a
  combobox is a field that opens its options below it, or above it where they
  do not fit below it and the window has more room above. Their options that
  are users show in the full form at the medium size with the username on a
  line of its own (Representation of a User): the display name and its labels
  on the first line, and below them `@` and the username in `text-13`,
  `fg-muted`, at weight 400, the two lines centered on the avatar, 6 px from
  the edges of the option, which is as high as they need; the name and the
  username wrap where the menu is too narrow, instead of ending with an
  ellipsis, so that the option shows them whole, the labels staying beside
  the name, centered on its lines, and its `check` or `loader-circle`, centered
  on the option, follows them. A select shows the user that it holds, or
  System (Representation of a User, No recorded actor), on one line, at the
  small size, with the username after the name, of which only the name with
  its username ends with an ellipsis, since the option of the user shows them
  whole. While options that they read load, or when their read fails, the
  loading indicator or the message of the failure shows in their place, as
  does, in a combobox, a line such as "No users match." when none matches; a
  select keeps the options that do not depend on the read. A select whose
  value another field sets while it holds a value, such as the severity of a
  new Ticket with a CVE ID, is disabled, at
  60 % opacity as a disabled button is, and shows in place of a value what
  sets it, in `fg-muted`, such as "From the CVE"; it keeps its choice for
  when that field is empty again. Disabled, it leaves the order of the
  keyboard focus, as a disabled button does, and assistive technologies read
  it, with what sets it, in the order of the page, after the field that
  disables it. A
  checkbox or a radio button is 16 px, with a `border-strong` boundary, a
  4 px radius or round, and when selected an `accent` fill with its mark,
  `check` or a dot of 6 px, in `on-accent`; a date field shows its parts as
  `docs/behaviors.md` (Input) orders them, each with its leading zeros, such
  as 08/01/2099 or 00:05, and ends with a quiet icon button 24 px square
  with `calendar` at 16 px in `fg-muted`, named "Calendar" followed by the
  name of its field, such as "Calendar From", which its tooltip shows, and
  the control of a date and time field of a form (`docs/behaviors.md`,
  Input) is 224 px wide; and a search field starts with `search` at 16 px
  and, with a value, ends with a clear button.
- A combobox of users, such as the user field of a grant, searches the
  directory, List Users, with the filters that its screen document states,
  such as active users only (Sentinel
  `docs/features/identity/user-management.md`, List Users), or another read
  of users with the search of the directory that its screen document names,
  such as the assignees of the Tickets. Once the user has
  typed at least 2 characters, without their surrounding whitespace, the
  shortest term that List Users searches, and has paused for 250 ms, it reads
  the first 20 users that match, by username, and opens them, each as an
  option that is a user (above), with the username and the labels
  (`docs/behaviors.md`, Representation of a User). With fewer characters, the
  menu says "Enter at least 2 characters.", without users that match "No
  users match.", and, below the users, when more match, how many, such as
  "The first 20 of 63 users that match. Type more to narrow them.", which a
  status region of the menu announces. The field takes at most the 500
  characters of a query parameter (Sentinel `docs/api-spec.md`, Query
  Parameter Length Limit). A user that the field does not offer,
  which its screen document names, shows the label that says why and is
  disabled. The user chosen shows in the field as the display name, `@`, and
  the username.
- A combobox of users whose screen document lists its users at once, such as
  the assignee picker of a Ticket, which lists only the users who can be the
  assignee (`docs/screen-map.md`, Roles, Principles), reads the first 20 of
  them, by username, as it opens, without a term, and lists them below the
  field in the same form, with, below them, when more are there, how many,
  such as "The first 20 of 63 users. Type to find the others.". With 1
  character, the list stays the one without a term; from 2 characters, it
  reads and lists the users that match, as above. A user whom its screen
  document puts first, such as the signed-in user, comes first, with the
  label that names them, such as You, apart from the other users by a
  `border` line, as a group of options: without a term at once, as one of
  the 20, also when they are not among the first 20 by username, and with a
  term when they match. A choice that is not a user, such as Unassign
  yourself or Unassigned, which its screen document names, comes first while
  no term is typed, as its name: in the group of the first user where there
  is one, and otherwise in a group of its own, apart from the users by a
  `border` line. Its field keeps the term,
  and the user who holds the field shows as the chosen item of a single
  selection, with `check` (Menus, Popovers, and Tooltips).
- In the menu of a select, such as a filter of one user among many (Lists),
  the combobox of users that lists its users at once holds the whole menu
  (Menus, Popovers, and Tooltips): its search field at the top, which takes
  the focus as the menu opens, and its list 8 px below the field, which
  scrolls beneath it. The select shows the value that applies as its option
  does, or a user on one line, as a select shows a user (above), with the
  username and the labels. A choice
  applies and closes the menu, as choosing the value that applies does,
  without a change. Escape empties the field while it holds a term, then
  closes the menu, whose field is empty each time it opens.
- A combobox that searches other records as the user types, such as the
  names of the packages that SMELT maintains, follows the combobox of users:
  from 2 characters without their surrounding whitespace, after a pause of
  250 ms, it reads the first 20 that match, in the order that its screen
  document states, and opens them, each as its text, with the
  line of none that matches, the line of how many more match, the loading
  indicator, and the message of a failure as there, in the words of its
  screen document. An option can hold two lines where its screen document
  states them, such as a Ticket with its status above its CVE ID: the second
  in `text-13`, `fg-muted`, cut with an ellipsis, 6 px from the edges of the
  option, which is as high as they need. A record that the field does not
  offer, which its screen document names, shows the label that says why and
  is disabled, as a user is. Where its value is the text that the user
  types, which the options only help to find, such as the name of a package
  or the identifier of a Ticket, the field takes a text that no option
  holds, choosing an option writes its text in the field, and below 2
  characters the menu stays closed without a line, since a shorter value can
  be valid; its text, other than whitespace, is input not yet submitted
  (`docs/behaviors.md`, Confirmation).
- The calendar of a date field opens in a popover (Menus, Popovers, and
  Tooltips), below the field and aligned to its start, or above it where
  the window has no room below, and moved toward the start where it would
  pass the end of the window; its content scrolls within it in a window
  shorter than it is. At its top, the month and the year in
  `text-14`, weight 600, between Previous and Next, quiet icon buttons
  32 px square with `chevron-left` and `chevron-right` at 16 px in
  `fg-muted`, named "Previous month" and "Next month", which their tooltips
  show, each disabled where the months beyond it hold no day that the
  calendar enables. Below, 8 px apart, the days of the
  month in weeks from Monday, under the initials of the days of the week in
  `text-12`, weight 500, `fg-muted`: each day a cell 32 px square with a
  6 px radius, its number in `text-14` and `tabular-nums`, `surface-hover`
  under the pointer and the focus ring on keyboard focus (Focus and Motion).
  The chosen day has an `accent` fill with its number in `on-accent`, today
  its number at weight 600, and a day that the calendar disables
  (`docs/behaviors.md`, Input) shows at 60 % opacity, as a disabled button
  does (Buttons and Links). The days of the months around it are left out,
  and the days take the height of six weeks in every month, so that the
  calendar keeps its size and Previous and Next their place.
- A segmented control chooses one value among a few, every value visible, as
  the calculator of FIRST shows the values of a metric of a CVSS vector: its
  values are segments 32 px high in a row with a `border-strong` boundary and
  a 6 px radius, apart by `border-strong` lines, each its label in `text-14`
  with 12 px of side padding, `surface-hover` under the pointer; the chosen
  one has an `accent` fill, `accent-hover` under the pointer, with its label
  in `on-accent` at weight 500. The row is as wide as its values and wraps
  where its place is narrower. Its name, in `text-14`, stands at the start of
  its line, in a column as wide as the longest name of its form, such as
  140 px, 12 px before the control, or above the control where the form is
  narrower than 320 px, and a note on the choice, such as the
  value of another assessment, follows below the control in `text-13`,
  `fg-muted`, which describes it. Assistive technologies read it as a group of
  radio buttons, between which the arrow keys move; the focus ring is drawn
  inside the segment, in `on-accent` on the chosen one. The controls are
  8 px apart; groups of such controls take a heading in `text-14`, weight
  600, 8 px above their first control and 20 px below the group before.
- A group of radio buttons chooses one value among a few whose meanings the
  user reads before choosing, such as the reason of an ignored Ticket: its
  label above it, as a field's, then its options 12 px apart, each its radio
  button, then, 8 px later, its label in `text-15`, such as a value with its
  mark (Values), and below the label its meaning in `text-13`, `fg-muted`,
  unless the label says it, such as a severity of Critical. The button, its
  label, and its meaning are one target, with the focus ring around the button
  on keyboard focus; assistive technologies read the label as the name of the
  option and its meaning as its description. Its error follows the options, as
  a field's does, gives each button a 2 px boundary in `danger-icon`, also the
  one selected, and is read with each option after its meaning, so that the
  option that holds the focus states it. Read-only, as while the change that
  sends it is in progress, it keeps its look and the focus. Its chosen option,
  or its first option without a choice, takes the focus for the group as the
  first field of a dialog as the dialog opens (`docs/behaviors.md`,
  Accessibility, Dialogs). A choice among a few short values that need no
  meaning, such as the values of a metric of a CVSS vector, is a segmented
  control instead (above).
- A checkbox that stands alone in a form, a choice that the user turns on,
  such as Confidential for a new Ticket, shows as an option of a group of
  radio buttons does: its box, then, 8 px later, its label in `text-15`, and
  below the label its meaning in `text-13`, `fg-muted`. The box and its label
  are its target, with the focus ring around the box on keyboard focus;
  assistive technologies read the label as its name and its meaning as its
  description. Read-only, as while the change that sends it is in progress,
  it keeps its look and the focus.
- In a form, a group of checkboxes chooses several values among a few whose
  meanings the user reads before choosing, such as the roles of a user: its
  label above it, as a field's, then its options 12 px apart, each a checkbox
  that stands alone (above), with its label and its meaning. Assistive
  technologies read the group by its label, and each option as a checkbox
  that stands alone.
- A text field whose value another record can give instead, such as the
  title of a Ticket, which can be that of its CVE (Ticket Title), is
  followed, 4 px below its description, by a checkbox that stands alone
  (above), named such as "Use the title of CVE-2099-0027", whose meaning is
  that value, read-only, in `text-15`, `fg`, a description cut as in Main
  Content, or, without one, its absent value in `fg-muted`, such as "No
  title". Checked, it disables the field, at 60 % opacity as a disabled
  button is, which keeps its text for when it is unchecked, leaves the order
  of the keyboard focus, and sends no text; a line below the field, in
  `text-13`, `fg-muted`, says what the change does with the record's own
  text, or with a text typed there, naming the record's own text or the
  typed one rather than "this", which assistive technologies would read
  next to the value of the checkbox, such as "Save removes SNTL-31's own
  title." or "Save doesn't keep the typed title."; the checkbox is
  read with that line too, which the form announces as it appears
  (`docs/behaviors.md`, Accessibility, Announcements). The field states no
  condition of its own: the error of an empty field names the checkbox,
  such as "Enter a title, or use the title of CVE-2099-0027.", shows at the
  field alone, and goes once the checkbox is checked.
- The field of a new password, which a user sets for an account, such as
  the password that an administrator resets, hides its characters, states
  its purpose to the browser as a new password, so that a password manager
  can propose and keep one, and takes pasting (WCAG 2.2, 1.3.5 Identify Input
  Purpose). A form of such a field that does not show the username of its
  account holds it hidden, as a username for the browser, so that a password
  manager keeps the password under that account rather than under the
  signed-in user. The control ends with a quiet icon button 24 px square
  with `eye` at 16 px in `fg-muted`, as the calendar of a date field does,
  named "Show" and what the field holds, such as "Show new password", which
  its tooltip shows: a toggle that shows the characters as typed, so that the
  user checks what they typed or pasted, `eye-off` then, which assistive
  technologies read as pressed while the characters show. The text of the
  field never runs under the button.
- A field whose value users copy character by character, such as a CVSS
  vector, shows its value in monospace (Font).
- A select of a value of a record within the line of the record, whose
  choice applies at once, such as the affectedness of a track of a Ticket,
  is quiet, so that a long list of records stays light: a quiet button
  (Buttons and Links) 28 px high, with 8 px of space before the value and
  6 px after `chevron-down`, in `text-14`, which keeps its colors in a
  hidden record (Detail Screens); the value shows at weight 400 as its
  choice does, such as with its mark, then `chevron-down` at 14 px in
  `fg-muted`, 6 px later. Its name states what it
  chooses, its record, and the value, such as "Affectedness of
  fictional-openssl, SUSE:FLES-15-SP7:Update: Affected". It opens its
  choices as a menu of single selection below its start, at least as wide
  as it, the chosen one with `check` (Menus, Popovers, and Tooltips), rather
  than as the options of a select, which change the value while the user
  types on the button closed. Choosing the value chosen closes the menu
  without a change.
- A switch turns a choice of a screen on or off at once, outside a form, such
  as showing the hidden records of a part: a rail 28 by 16 px, round, with a
  1 px `border-strong` boundary on `neutral-soft` and a knob of 12 px in
  `fg-muted` at its start; on, the rail is `accent`, its boundary too, and
  the knob is in `on-accent` at its end. Its label follows 6 px later, in
  `text-13`, `fg-muted`, and the switch with its label is the target, at
  least 24 px high. Disabled, it shows at 60 % opacity. Assistive technologies
  read it as a switch, on or off. A choice that a user returns to with the
  URL, such as showing the hidden records, is in the URL
  (`docs/screen-map.md`, Browser History).

### Dialogs

- A dialog is centered over `overlay`, on `surface` with a `border` line, an
  8 px radius, `shadow-xl`, and 20 px of padding: at most 400 px wide for a
  confirmation and for a dialog that only shows values, such as About
  Sentinel (Account Menu), and 560 px for a dialog with a form, or 488 px
  for a dialog whose content is a form alone, the 448 px of a form in a page
  with the padding of the dialog, or 880 px for a dialog whose form holds
  two columns (Forms). A dialog taller than the window scrolls its content
  and keeps its buttons in view.
- A dialog can show one of several forms of the same change on tabs at the
  top of its content, such as the versions of a CVSS assessment: tabs as
  those of a detail screen (Detail Screens), above a `border` line across
  the width, with the content of the selected tab 20 px below it. A tab opens
  when the user clicks it or presses Enter or Space, and each keeps its input
  while another shows; the first field of the selected tab takes the focus
  as the dialog opens. After the action of a tab succeeds, the dialog stays
  open on another tab that holds input and where the action still applies,
  with a `success` message above the tabs that says what the action did
  (Messages). An icon after the label, 6 px later, at 14 px in
  `fg-muted`, can mark a tab, such as the default version, with a tooltip
  that says what it means, which shows, stays, and hides as every tooltip
  does (Menus, Popovers, and Tooltips), on the hover and the keyboard focus
  of the tab; Escape hides it without closing the dialog. Assistive
  technologies read the meaning of the mark in the name of the tab and its
  explanation as the description of the tab.
- Its title is in `text-16`, weight 600, its text in `fg-muted`, and its
  buttons, 40 px high, close it aligned to its end: Cancel, or Keep editing,
  as a secondary button, then the action, primary or danger as Buttons and
  Links states (`docs/behaviors.md`, Confirmation). A second action that
  removes the value that the dialog edits, such as Remove date in the dialog
  of the Coordinated Release Date of a Ticket (`docs/screens/ticket.md`,
  Actions), starts the line as a secondary button, apart from Cancel and the
  action; while one of the two is in progress, the other is disabled.
- A centered dialog has no close icon: Cancel, Close, and Escape close it.

### Messages

- A message is a box in the soft background of its tone, with its text and
  icon in the tone's `on-soft` color, a 6 px radius, 8 px of vertical and
  12 px of side padding, and `text-15`. It starts with the icon of its tone
  at 18 px; a link in it is in the color of its text, underlined, at weight
  500; the reference of an error follows on its own line as "Reference:" and
  the identifier in monospace; and in the message area it ends with a dismiss
  button, `x` at 16 px in a 24 px target, named "Dismiss".
- In the message area (Main Content), which floats over the content, a
  message also has a `border` line and `shadow-lg`, as a popover does. A
  message that goes on its own (`docs/behaviors.md`, Outcome of a Change)
  shows the time left as a line 2 px high in its `on-soft` color along its
  top edge, inside its radius, which starts across the whole width and
  shortens toward the start until the message goes; it stops while the
  countdown waits, and under reduced motion it stays across the whole width
  (Focus and Motion). A message that stays until it is dismissed has no such
  line, so that the line tells the two apart.
- The tone follows the message: `success` for a change that succeeded,
  `info` for an operation that started and for information, `warning` for a
  change that Sentinel did not confirm (`docs/behaviors.md`, Retries and
  Unconfirmed Changes), and `danger` for an error.
- When data stays shown after a new read of it failed, or after a read that
  only adds marks to it failed, a `warning` message above the data says that
  it could not be updated, or what could not be shown or updated, followed
  8 px below by Try again as a secondary button when the failure offers it
  (`docs/behaviors.md`, Where Errors Appear). The button stands outside the
  message, on the background of the screen or of its part, against which its
  boundary keeps its contrast (Contrast Table).

### Loading

- The loading indicator is `loader-circle` at 18 px in `fg-muted`, turning,
  followed by "Loading" in `fg-muted`, centered in the place of the part that
  waits (`docs/behaviors.md`, Loading). As the UI loads, before it shows any
  screen, the indicator is centered in the window, without the sidebar
  (`docs/behaviors.md`, Session State).
- Data that stays shown while other data loads, or while it is read again
  after a read of it failed, is marked by a progress bar, 2 px high in
  `accent`, running along the top edge of its frame or part; the data itself
  does not change its appearance.

### Empty States

- An empty list shows, in place of the rows and inside the table's frame, or
  in place of the events of a timeline (Timelines), its message (`docs/behaviors.md`, Empty States) in `fg`, centered, with 40 px of
  space above and below, and its action below it as a secondary button, such
  as "Create Ticket" with `plus` or "Clear filters" with `x`.
- A part of a screen without items shows its short line in `fg-muted`.

### Errors in Place of Content

- An error in place of the content of a screen shows the level-one heading
  that names the error, its message in `fg-muted`, the reference of the error
  when it has one, and its action, Try again or Reload page as a secondary
  button, or a link to the landing, aligned to the start and at most 560 px
  wide (`docs/behaviors.md`, Default Presentation by Status).
- An error in place of a part shows the same inside the part, below its
  heading, without a heading of its own.

### Menus, Popovers, and Tooltips

- A menu or a popover is on `surface`, with a `border` line, an 8 px radius, a
  shadow, and 4 px of padding, or 16 px for a popover that holds fields, such
  as that of Filters (Lists), 12 px for the calendar of a date field, or
  8 px for the menu of a select that holds a combobox of users (Forms). A
  menu item is 36 px high with a 6 px radius and 10 px of side padding, its
  icon at 16 px in `fg-muted` before its label in `text-15`, and
  `surface-hover` under the pointer and on focus, with the focus ring inside it
  on keyboard focus (Focus and Motion). The heading of a section is in
  `text-12`, weight 500, `fg-muted`; groups are separated by `border` lines;
  an item of a single selection ends with `check` at 16 px when it is
  selected; and an item that leads to another site, such as Guides (Account
  Menu), ends with `external-link` at 16 px in `fg-muted`, and its accessible
  name follows `docs/behaviors.md` (Links to Other Sites, Marked). While the
  change that an item started is in progress, the item is busy:
  `loader-circle` at 16 px in `fg-muted`, turning, takes the place of its
  icon, as on a busy button (Buttons and Links), or, in an item of a single
  selection, of its `check` at its end (`docs/behaviors.md`, Loading). An
  item that holds the focus keeps it while it is busy, and assistive
  technologies read with it, as its description, the change in progress, in
  the words of the document that specifies its menu, such as "Excluding." in
  a screen document or "Signing out" in Account Menu. Meanwhile the other
  items of its menu, or of the list of a combobox whose choice applies at
  once, such as the assignee picker of a Ticket (Forms), start nothing, so
  they are unavailable: they show at 60 % opacity, as a disabled button does
  (Buttons and Links), the arrow keys pass over them, and assistive
  technologies read them as unavailable. An item whose change
  applies at once keeps its menu open, busy, until Sentinel answers; the
  menu cannot be closed meanwhile, and then closes, with the focus on its
  button (`docs/behaviors.md`, Loading).
- The other actions of a record within a part, such as a package or a track
  of a Ticket, are a menu: an icon button of 24 px with `ellipsis` at 16 px
  in `fg`, which keeps its color in a hidden record (Detail Screens), named
  "Actions of" and its record, such as "Actions of fictional-openssl",
  whose tooltip says "Actions", at the end of the line or the band of the
  record, which opens the actions below its end, at least 176 px wide and as
  wide as their longest item (Detail Screens). The menu takes the name of
  its button.
- A tooltip inverts the colors of text: `surface` on an `fg` background, in
  `text-13`, weight 500, with a 6 px radius and 6 px by 10 px of padding; how
  many more values a "+N" has than its tooltip lists is in `muted-on-fg`
  (Tables). It shows after 300 ms of hover and at once on keyboard focus,
  stays while the pointer is over it, and Escape hides it (WCAG 2.2, 1.4.13
  Content on Hover or Focus). It names an icon alone or a compact avatar,
  states what the mark before a link shows, such as the state of a request
  (Other Values), or lists the values of a "+N" (Tables); it never holds the
  only means to act. A compact avatar that links to the user's page shows
  the preview of its user instead (Representation of a User).
- A name that opens a popover with the details of its record, and with the
  record's actions for a user who can take them, such as a Product of a
  package tree or the CNA of a CVE, is a button in the style of the text
  around it, with a dotted underline in `border-strong` 3 px below it, in
  `fg` under the pointer; it wraps, and its target is at least 24 px high.
  Its popover is 320 px wide, with 16 px of padding, in `text-14`, below the
  name and aligned to its start, or above it where the window has no room
  below, moved toward the start where it would pass the end of the window,
  and its content scrolls within it in a window shorter than it is:
  its title, the name, in `text-16`, weight 600, wrapping; below it, in
  `text-13`, `fg-muted`, what identifies the record further, such as a CPE; a
  `border` line with 12 px of space above and below it; the details as a
  description list (Detail Screens); and, with actions, another such line and
  the actions as the items of a menu named "Actions", one stop of the Tab
  key within which the arrow keys move, the icons of the items at the start
  of the details. A field of the details whose value can run to
  many lines, such as the scope of a CNA, comes last, its term above its
  value, as in a list narrower than 280 px, across the width of the list,
  and, where its screen document states it, cut to its first four lines with
  Show more (Main Content). The name of a user in the details wraps instead
  of ending with an ellipsis, since nothing else in the popover shows it
  whole (Representation of a User). Details that the popover reads as it
  opens, such as those of a CNA, show the loading indicator (Loading) in
  their place until their read arrives, and, when it fails, a line in
  `fg-muted` that says so, which the popover announces, since it holds the
  focus (`docs/behaviors.md`, Loading; Accessibility, Announcements); its
  next opening reads them again. The popover takes the focus itself as it
  opens (`docs/behaviors.md`, Accessibility, Dialogs); Tab reaches its actions,
  and the rest of the page is out of reach while it is open. Escape or a
  click outside closes it and returns the focus to the name, except while
  one of its actions is in progress, which marks its item busy
  (`docs/behaviors.md`, Loading); the action then closes the popover, with
  the focus on the name, or where Dialogs leads when the name is gone
  (`docs/behaviors.md`, Accessibility), and its outcome shows as
  that of any other change (`docs/behaviors.md`, Where Errors Appear;
  Outcome of a Change).
- A value that opens a popover with what it encodes, such as the vector of a
  CVSS assessment with its metrics in words, is a button in the style of a
  name that opens a popover, in the type of the value, such as monospace, and
  its popover is that of such a name, without actions: its title names the
  record of the value; below it, in place of what identifies the record
  further, the value itself, in its type, which the user can select and copy;
  and the details as a description list whose terms take the width of the
  longest one, so that none wraps (Detail Screens). A link to another site
  that explains the value follows the details, below another `border` line.
- A value that opens the records related to it, such as the delivery of a
  track with its requests, is a button in the style of a name that opens a
  popover, named after what the value is, its record, and the value, such as
  "Delivery of fictional-openssl, SUSE:FLES-15-SP7:Update: In progress", and
  its popover is that of such a name, without actions: its title names the
  value without stating it, such as "Delivery", since the line of the button
  shows it; then the `border` line and the records as a description list
  whose terms take the width of the longest one. Tab reaches the links and
  buttons of the records, and Escape first hides a tooltip that shows in the
  popover, then closes it, as in Phases (Track Milestones).

## Representation of a User

`docs/behaviors.md` (Representation of a User) defines what shows for a user.
This section defines the dimensions of its three sizes, where each is used,
where the labels show, a group of users, the heading of the page of a user,
the preview of a user, and the roles of a user.

| Size | Avatar | Use |
|---|---|---|
| Small | 24 px | Text, table rows, and the value of a select |
| Medium | 32 px | The options of a field, other lists of users, such as the access grants of a Ticket, a group of users, the account button, and the account menu |
| Large | 64 px | The heading of the page of a user, and the preview of a user |

- **Full form:** the avatar, 6 px of space, or 12 px at the large size, and
  the display name in the surrounding text's style; where the username
  follows, as `@` and the username (`docs/behaviors.md`, Representation of a
  User), it comes after a space, in `fg-muted` at weight 400, or, in the
  account menu, an option of a field, and the heading of the page of a user,
  on a line of its own below the name and its labels (Account Menu; Forms;
  Heading of the page of a user), and in the preview of a user on a line of
  its own between the name and the
  labels (Preview of a user). The `@` sets it apart from the name without
  relying on color, also for an inactive user, whose name is in `fg-muted`
  too. In running text, such as the sentence of an event (Timelines), the name
  stands on the baseline of the text around it, and the avatar is centered on
  the line, as the dot of a severity is (Severity); elsewhere, the name and
  the labels are centered on the avatar, except in the account menu and an
  option of a field, whose two lines are, in the heading of the page of a
  user, whose three lines are, and in the preview of a user, whose two
  lines, or three with the labels, are (Account Menu; Heading of the page of
  a user; Preview of a user).
- **Inactive and Bot:** the label (Labels) follows the name, or the username
  where it follows the name, or, in the preview of a user, stands on the line
  below the username (Preview of a user). A label that a place adds to a
  user, such as You for the signed-in user or the label that says why a field
  does not offer a user (Forms), follows Bot and Inactive on their line. An
  inactive user's name is in `fg-muted`, and its avatar is the generated one,
  in gray (Avatar). Where the place is too narrow, only the name, with the
  username that follows it, ends with an ellipsis, unless a table, the
  account menu, an option of a field, the heading of the page of a user, the
  preview of a user, the explanation of a priority, or the description list
  of a popover wraps it (Tables; Account Menu; Forms; Heading of the page of a
  user; Preview of a user; Priority, Explanation; Menus, Popovers, and
  Tooltips); the labels always show whole, before whatever ends the line,
  such as the `check` of an option or the `chevron-down` of a select. A name
  that ends with an ellipsis shows whole in the preview of its user where it
  links to their page, such as at a zoom of 400 %, and in the account menu
  for the account button.
- **Compact form:** the avatar alone in its control, with the tooltip of its
  name, or, where it links to the user's page, the preview of its user in
  place of the tooltip (below).
- **Group of users:** the users of a group, such as the participants of a
  Ticket, in the compact form at the medium size, 6 px apart, in rows that
  wrap, every user shown. The group is named by its heading and is one stop
  of the Tab key, within which the arrow keys move from user to user; each
  user takes the focus and shows the preview of the user, and Enter follows
  its link to the user's page (`docs/behaviors.md`, Representation of a
  User).
- **Name form:** the full form without the avatar and the 6 px of space after
  it, and without the username (`docs/behaviors.md`, Representation of a
  User); it has no size, since the sizes are those of the avatar.
- **A user that links to their page as a detail** of another record
  (`docs/behaviors.md`, Representation of a User, Preview of a user) keeps
  the style and the colors of the full form, in a table, a list, or running
  text alike, unlike the other links (Buttons and Links): a list or a table
  shows many users, whose names in `link` would compete with the identifiers
  of the records, and the avatar marks the user in running text. So an
  inactive user's name stays in `fg-muted`, and the name ends with an
  ellipsis or wraps as the full form states (Inactive and Bot). The name
  alone, not the username and the labels, is underlined under the pointer
  and on keyboard focus, and the target is the whole representation, with
  the focus ring around it. In the compact form, the avatar alone is the
  link, with the focus ring following its shape (Focus and Motion).
- **A user that links to their page as the record of a row** of Users of
  Administration is the identifier of the row, and follows Tables: the name
  is in `link` at weight 500, also for an inactive user, whose label and gray
  avatar show the state.
- **Heading of the page of a user:** the heading row of the page
  (`docs/screen-map.md`, Areas and Screens), at least 72 px high, the height
  of its three lines: the avatar at the large size and, 12 px after it, three
  lines centered on it: the display name, the level-one heading in `text-20`,
  weight 600 (Main Content), in `fg-muted` for an inactive user, followed by
  its labels; below them `@` and the username in `text-14`, `fg-muted`, at
  weight 400, followed 12 px later by the email of the user in the same style,
  as text, not a link (`docs/behaviors.md`, Links to Other Sites), which moves
  below the username where the line is too narrow; and, 4 px below, the roles
  of the user (Roles). The name, the username, and the email wrap instead of
  ending with an ellipsis, the email at any character. The user neither is a
  link nor shows a preview there (`docs/behaviors.md`, Representation of a
  User, Link to the user).
- **Preview of a user:** a popover with the width, padding, type, and
  placement of the popover of a name (Menus, Popovers, and Tooltips),
  without its title, and named by the display name: the avatar at the large
  size and, 12 px after it, the display name in `text-16`, weight 600, in
  `fg`, or in `fg-muted` for an inactive user, the username below it as `@`
  and the username in `text-14`, `fg-muted`, and the labels below that, the
  name and the username wrapping instead of ending with an ellipsis, so that
  the preview shows them whole.
  Then a `border` line 12 px below, and 12 px below the line the roles
  (Roles). While the directory entry loads, the loading indicator (Loading)
  takes the place of the roles, and its failure line, in `fg-muted`, does
  when the read fails (`docs/behaviors.md`, Representation of a User,
  Preview of a user). It shows once the pointer has rested on the link for
  600 ms, or the keyboard focus has stayed on it as long, so that a pointer
  that crosses a table or a list of users shows nothing, except while
  another preview or a tooltip shows or right after it closed, when it shows
  at once, so that a group of users is quick to scan. One preview or tooltip
  shows at a time: one that shows closes the other. It stays while the pointer
  is over the link, over the preview, or between them, or while the keyboard
  focus is on the link, and closes 200 ms after the pointer and the focus have
  left them, so that the pointer can move from the link to the preview, and at
  once on Escape (WCAG 2.2, 1.4.13 Content on Hover or Focus). It appears and
  closes at once (Focus and Motion).
- **Roles:** a value made of labels alone (Labels), each role a label, also a
  role that the pinned contract does not list, as received
  (`docs/behaviors.md`, Unknown Values), and "No roles" in `fg-muted`
  (`docs/behaviors.md`, Representation of a User, Roles). Where no term names
  them, as in the preview of a user and the heading of the page of a user,
  assistive technologies read their list as "Roles". They show below the
  name of the user, never beside it, so that they are not taken for
  Inactive and Bot.
- **No recorded actor:** a square of the avatar's size, on `neutral-soft`
  with a corner radius of 20 %, holding the Sentinel mark (Sentinel Mark) at
  70 % of that size in `neutral-on-soft`, then, 6 px later, "System" in the
  surrounding text's style. It is square like the avatar of a bot account,
  because neither stands for a person, and differs from it by the Sentinel
  mark in place of the cells (Avatar). "System" stands as the name of the
  full form does.

## Avatar

The avatar of a person is the person's profile picture, the picture whose URL
Sentinel returns as `avatar_url` (Profile Picture), and otherwise, as for
every inactive user and bot account, the generated avatar: a square image
that the UI generates from the user's `id`, which is stable and never changes
(Sentinel `docs/api-spec.md`, User References in Responses), in the colors
that the user's `bot` and `active` select. The definition of the generated
avatar is exact, so that any implementation, in any language, draws the same
image.

The UI shows the avatar through a shape, as a mask that hides what lies
outside it: for a person, a circle that touches the sides of the square,
which hides the corners of a profile picture and part of the cells of the
generated avatar in the corners; for a bot account, the square with its
corners rounded at 20 % of its size. The shape belongs to how the UI shows
the avatar, not to the definition of the generated avatar.

### Profile Picture

- The profile picture fills the square of the avatar's size, scaled to
  cover it and cut at its edges rather than distorted where it is not square,
  and shows through the circle of a person, which tells it from the square
  avatar of a bot account, since a picture has a lightness of its own.
- While the picture loads, the square shows `avatar-bg`, the background of
  the generated avatar, through the circle, and the picture appears over it
  at once (Focus and Motion); `avatar-bg` also shows through the transparent
  parts of a picture.
- A picture that fails to load, such as one whose URL no longer works or
  whose host the Content Security Policy does not allow
  (`docs/architecture.md`, Security Headers), gives way to the generated
  avatar, at the same size and in the same place, without the browser's mark
  of a broken image.
- Like the generated avatar, the profile picture has no border and is the
  same in both themes: the UI does not change its colors.

### Definition, Version 1

1. **Seed:** the `id`, in its hyphenated form of 36 characters, converted to
   lower case, encoded in UTF-8.
2. **Digest:** the SHA-256 digest of the seed, 32 bytes. Its bits are
   numbered from 0, the most significant bit of byte 0 first: bit `k` is bit
   `7 - (k mod 8)`, counting from the least significant, of byte
   `floor(k / 8)`.
3. **Pattern:** a grid of 5 columns and 5 rows, columns 0 to 4 from left to
   right and rows 0 to 4 from top to bottom. For columns `c` from 0 to 2 and
   rows `r` from 0 to 4, bit `5c + r` fills the cell of column `c` and row
   `r` when it is 1. Column 3 repeats column 1 and column 4 repeats column 0,
   so the pattern mirrors around its center column. When bits 0 to 14 are all
   0, which about one id in 32,768 gives, column 2 is filled instead.
4. **Color:** bits 16, 17, and 18, read as an unsigned number with bit 16 the
   most significant, that is the three most significant bits of byte 2,
   select the color of the Palette by its index. Bit 15 is not used. The
   avatar of an inactive user, whose `active` is `false`, takes the gray of
   the Palette instead, whatever the index.
5. **Drawing:** a square of 6 by 6 units, and for each filled cell a square
   of 1 by 1 unit at `(0.5 + column, 0.5 + row)`; the filled cells form one
   shape, so that no seam shows between neighbors at any size. For a person,
   the square is filled with `#F0F0F0` and the cells with the color; for a
   bot account, whose `bot` is `true`, the colors are inverted: the square
   takes the color and the cells `#F0F0F0`. The picture has no border and is
   the same in both themes; it scales to the size of its use, and until it is
   drawn its place stays empty at that size.

The `id` is the input because it never changes: a username and an email
address can change, and a digest of an email address could identify its user
elsewhere. The digest spreads every bit of the `id` over the pattern, so that
ids that share their leading characters, as time-ordered ids created together
do, still look different. SHA-256 is available in the browser's Web Crypto
API in the secure contexts in which the UI runs and in the standard library
of most languages.

The generated avatar of a bot account differs from that of a person by two
cues that do not depend on hue, its shape and its lightness, in both themes
and at every size. The shape alone would not suffice: `#F0F0F0` differs
little from the page and the surfaces of the light theme, where the outline
of a person's generated avatar shows only through its cells. The gray of an
inactive user shows the state on the avatar itself, also where no label
follows it (`docs/behaviors.md`, Representation of a User), and a bot account
keeps its shape.

### Palette

| Index | Color | Contrast with `#F0F0F0` |
|---|---|---|
| 0 | `#65730F` | 4.59 |
| 1 | `#C2410C` | 4.54 |
| 2 | `#A16207` | 4.32 |
| 3 | `#15803D` | 4.40 |
| 4 | `#0F766E` | 4.80 |
| 5 | `#0369A1` | 5.20 |
| 6 | `#4338CA` | 6.93 |
| 7 | `#A21CAF` | 5.54 |
| Gray, for an inactive user | `#6E6E6E` | 4.47 |

Every color has a contrast of at least 3:1 with `#F0F0F0` (WCAG 2.2, 1.4.11
Non-text Contrast), also in the generated avatar of a bot account, which
swaps the two. The Palette has no red, which is kept for what needs attention
at once (Principles): the square of a bot account in red would look like the
P1 mark. The colors and `#F0F0F0` are tokens, `avatar-0` to `avatar-7`,
`avatar-inactive`, and `avatar-bg`, with one value for both themes.

### Versions

This is version 1. A change of any step of the definition or of the Palette
changes the generated avatar of every user, so it is made only as a new
version, which this document numbers and gives new test vectors.

### Test Vectors

The ids are fictional. Vectors 1 to 4 share their first 48 bits, which a
time-ordered id fills with the millisecond of its creation, and differ only
in their last character; vector 5 differs from vector 1 only in its twelfth
hexadecimal digit, one millisecond later; vector 6 is vector 1 in upper case
and gives the same avatar; and vector 7 has bits 0 to 14 all 0 and shows the
filled center column. The cells list the 15 cells of step 3, cell `5c + r`
in position `5c + r`, 1 for a filled cell; the grids show filled cells as
`#`, row 0 first.

| Vector | Id | First 3 bytes of the digest | Cells | Color |
|---|---|---|---|---|
| 1 | `019a2b3c-4d5e-7f00-8000-000000000001` | `70b0e4` | `011100001011000` | 7 |
| 2 | `019a2b3c-4d5e-7f00-8000-000000000002` | `a05ad9` | `101000000101101` | 6 |
| 3 | `019a2b3c-4d5e-7f00-8000-000000000003` | `013db2` | `000000010011110` | 5 |
| 4 | `019a2b3c-4d5e-7f00-8000-000000000004` | `d0fb93` | `110100001111101` | 4 |
| 5 | `019a2b3c-4d5f-7f00-8000-000000000001` | `2f717f` | `001011110111000` | 3 |
| 6 | `019A2B3C-4D5E-7F00-8000-000000000001` | `70b0e4` | `011100001011000` | 7 |
| 7 | `019a2b3c-4d5e-7f00-8000-0000000080d5` | `00008f` | `000000000011111` | 4 |

```text
1 and 6   2         3         4         5         7
..#..     #...#     ..#..     #.#.#     .###.     ..#..
#.#.#     ..#..     ..#..     #.#.#     .###.     ..#..
#...#     #.#.#     .###.     ..#..     ##.##     ..#..
##.##     .....     ..#..     ##.##     .....     ..#..
.....     .###.     .....     .###.     ##.##     ..#..
```

The colors of vector 1 for each kind of user, whose cells stay the same:

| User | Square | Cells |
|---|---|---|
| A person | `#F0F0F0` | `#A21CAF`, color 7 |
| A bot account | `#A21CAF` | `#F0F0F0` |
| An inactive person | `#F0F0F0` | `#6E6E6E` |
| An inactive bot account | `#6E6E6E` | `#F0F0F0` |

An implementation is correct when it gives these cells and colors for every
vector, the mirrored grids above, and these colors for each kind of user.

## Open Decisions

No decision is open. A decision that is not taken yet is listed here, with who
takes it, and every design that depends on it waits for it.
