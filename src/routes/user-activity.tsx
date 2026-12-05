import { getLocalTimeZone, today } from "@internationalized/date";
import { keepPreviousData } from "@tanstack/react-query";
import {
  createRoute,
  linkOptions,
  redirect,
  useNavigate,
} from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import type {
  OwnTicketAuditEventData,
  OwnTicketAuditListResponse,
} from "../api/generated/model";
import { useListMyTicketEvents } from "../api/generated/ticket-audit-log";
import { ButtonLink } from "../components/button-link";
import { ConfidentialMark } from "../components/confidential-mark";
import { COUNT, counted } from "../components/count";
import { EmptyState } from "../components/data-table";
import { LAST_DAY } from "../components/date-field";
import { DateRangeFilter, instantsOf } from "../components/date-range-filter";
import {
  ClearFilters,
  ClearFiltersAction,
  FilterGroup,
  Filters,
} from "../components/filters";
import { Link } from "../components/link";
import { Loading, UpdatingBar } from "../components/loading";
import { Pagination } from "../components/pagination";
import { dataPlace } from "../components/read-view";
import {
  ResultAnnouncement,
  useChangedSinceOpened,
} from "../components/result-announcement";
import { FocusHandOff } from "../components/screen-heading";
import { SearchField } from "../components/search-field";
import {
  KIND_IDS,
  KIND_OPTIONS,
  KINDS,
} from "../components/ticket-event-kinds";
import { ownTimelineEventOf } from "../components/ticket-event-sentences";
import { isTicketId } from "../components/ticket-id";
import { Timeline, type TimelineRecord } from "../components/timeline";
import {
  dateParam,
  LAST_PAGE,
  SEARCH_MAX_LENGTH,
  searchRedirect,
  searchTermParam,
  stringifySearch,
  valueListParam,
  wholeNumberParam,
} from "../search-params";
import { userRoute } from "./user";

// The tab Activity of the page of a user (docs/screens/user.md, Activity):
// the signed-in user's own events on the Tickets that they can see, from
// List My Ticket Events, as a timeline of their own actions
// (docs/design-system.md, Timelines), which the user searches and filters by
// kind and period (Sentinel docs/features/tickets/ticket-audit-log.md, List
// My Ticket Events). The page shows the tab on the user's own page alone, and
// leads from its path on the page of another user (src/routes/user.tsx).

// The events of a page.
const PER_PAGE = 50;
// The first date of the period, in the URL and in its fields
// (docs/screens/user.md, Navigation; Activity); its last date in the URL is
// the last day of a date field (src/components/date-field.tsx).
const FIRST_DAY = "1970-01-01";

// --------------------------------------------------------------------------
// The search parameters (docs/screens/user.md, Navigation).

const periodDateParam = dateParam(FIRST_DAY, LAST_DAY.toString());

const activityParams = z.object({
  search: searchTermParam,
  kind: valueListParam(KIND_IDS),
  from: periodDateParam,
  to: periodDateParam,
  page: wholeNumberParam(LAST_PAGE),
});

type ActivitySearch = z.output<typeof activityParams>;

// The parameters in the form that the tab gives them: without the first
// page, and without a range whose start follows its end (docs/behaviors.md,
// Invalid Search Parameters).
const activitySearch = activityParams.transform((search): ActivitySearch => {
  const inverted =
    search.from !== undefined &&
    search.to !== undefined &&
    search.from > search.to;
  return {
    ...search,
    from: inverted ? undefined : search.from,
    to: inverted ? undefined : search.to,
    page: search.page === 1 ? undefined : search.page,
  };
});

// The number of the filters that apply.
function filtersApplied(search: ActivitySearch): number {
  return [search.kind, search.from ?? search.to].filter(
    (value) => value !== undefined,
  ).length;
}

// What the user refined the events with: the search alone, filters, with or
// without the search, or nothing.
function refinedBy(search: ActivitySearch): "search" | "filters" | undefined {
  if (filtersApplied(search) > 0) {
    return "filters";
  }
  return search.search === undefined ? undefined : "search";
}

// --------------------------------------------------------------------------
// The tab.

// The empty state of a page without events (docs/behaviors.md, Empty States).
function emptyMessage(
  { meta }: OwnTicketAuditListResponse,
  search: ActivitySearch,
): string {
  if (meta.total > 0) {
    return "There are no events on this page.";
  }
  switch (refinedBy(search)) {
    case "search":
      return "No events match the search.";
    case "filters":
      return "No events match the filters.";
    default:
      return "No events.";
  }
}

// What the timeline shows, in words, which assistive technologies announce
// after another page, search, or filter (docs/behaviors.md, Accessibility,
// Focus after a navigation).
function resultText(
  list: OwnTicketAuditListResponse,
  search: ActivitySearch,
): string {
  const { data, meta } = list;
  if (data.length === 0) {
    return emptyMessage(list, search);
  }
  if (meta.total <= meta.per_page) {
    return counted(meta.total, { one: "event", other: "events" });
  }
  const first = (meta.page - 1) * meta.per_page + 1;
  const last = first + data.length - 1;
  return `${COUNT.format(first)}–${COUNT.format(last)} of ${COUNT.format(meta.total)} events`;
}

// The Ticket of an event, under whose heading its consecutive events of a day
// stand: its identifier, a link to its screen when it has the form of the
// contract, underlined under the pointer and on focus, as an identifier in a
// list is (docs/design-system.md, Buttons and Links), followed by the lock of
// a confidential Ticket, and its CVE ID, as text, since a CVE has no screen
// (docs/screen-map.md, Links Between Areas), or nothing without one. Both
// describe the Ticket as it is now (Sentinel
// docs/features/tickets/ticket-audit-log.md, List My Ticket Events).
function recordOf(event: OwnTicketAuditEventData): TimelineRecord {
  const ticketId = event.ticket_id;
  return {
    key: ticketId,
    identifier: (
      <>
        {isTicketId(ticketId) ? (
          <Link
            placement="list"
            href={linkOptions({
              to: "/tickets/$ticketId",
              params: { ticketId },
            })}
          >
            {ticketId}
          </Link>
        ) : (
          ticketId
        )}
        {event.is_confidential && <ConfidentialMark />}
      </>
    ),
    value: event.cve_id,
  };
}

// The search parameters of the read of the events that shows, which stays
// while other data loads, so that its empty state and its pagination keep
// them.
function useShownSearch(
  read: { dataUpdatedAt: number; isPlaceholderData: boolean },
  search: ActivitySearch,
): ActivitySearch {
  const [shown, setShown] = useState({ at: 0, search });
  if (!read.isPlaceholderData && read.dataUpdatedAt !== shown.at) {
    setShown({ at: read.dataUpdatedAt, search });
  }
  return shown.search;
}

function UserActivity() {
  const { username } = userActivityRoute.useParams();
  const search = userActivityRoute.useSearch();
  const navigate = useNavigate();
  const page = search.page ?? 1;

  const types = search.kind?.flatMap(
    (id) => KINDS.find((kind) => kind.id === id)?.types ?? [],
  );
  const events = useListMyTicketEvents(
    {
      event_type: types,
      search: search.search,
      ...instantsOf({ start: search.from, end: search.to }),
      page,
      per_page: PER_PAGE,
    },
    { query: { placeholderData: keepPreviousData } },
  );
  const lastDay = today(getLocalTimeZone()).toString();
  const shownSearch = useShownSearch(events, search);
  const refined = refinedBy(search);

  const refine = (change: Partial<ActivitySearch>) => {
    void navigate({
      to: "/users/$username/activity",
      params: { username },
      search: (previous) => ({ ...previous, ...change, page: undefined }),
    });
  };
  const clearFilters = () => {
    void navigate({
      to: "/users/$username/activity",
      params: { username },
      search: {},
    });
  };
  const pageHref = (target: number) =>
    linkOptions({
      to: "/users/$username/activity",
      params: { username },
      search: { ...shownSearch, page: target === 1 ? undefined : target },
    });

  // A change of the page, the search, or a filter announces what the
  // timeline shows, once it shows it; the tab as it opens does not
  // (docs/behaviors.md, Accessibility, Focus after a navigation).
  const key = stringifySearch(search);
  const changed = useChangedSinceOpened(key);
  const announcement =
    changed && events.status === "success" && !events.isPlaceholderData
      ? resultText(events.data, search)
      : "";

  const place = dataPlace(events);
  const data = place.data;

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p className="me-auto max-w-180 min-w-0 grow basis-60 pe-2 text-14 text-fg-muted">
          Your actions on the Tickets that you can see. What Sentinel did as a
          result shows in the audit log of each Ticket.
        </p>
        <SearchField
          placeholder="Search events"
          applied={search.search ?? ""}
          maxLength={SEARCH_MAX_LENGTH}
          onApply={(term) => {
            refine({ search: term });
          }}
        />
        <Filters applied={filtersApplied(search)}>
          <FilterGroup
            label="Kind"
            options={KIND_OPTIONS}
            selected={search.kind ?? []}
            onChange={(values) => {
              refine({ kind: values });
            }}
          />
          <DateRangeFilter
            startLabel="From"
            endLabel="To"
            applied={{ start: search.from, end: search.to }}
            min={FIRST_DAY}
            max={lastDay}
            onApply={({ start, end }) => {
              refine({ from: start, to: end });
            }}
          />
        </Filters>
        {refined !== undefined && <ClearFilters onPress={clearFilters} />}
      </div>
      <div className="relative mt-4">
        {place.updating && <UpdatingBar />}
        {place.failure ?? place.warning}
        {data === undefined ? (
          place.waiting && <Loading />
        ) : data.data.length === 0 ? (
          // A key of each place, so that the one that leaves the page hands
          // the focus off, rather than taking the content of the other.
          <FocusHandOff key="empty">
            <EmptyState
              message={emptyMessage(data, shownSearch)}
              action={
                data.meta.total > 0 ? (
                  <ButtonLink href={pageHref(1)}>
                    Go to the first page
                  </ButtonLink>
                ) : refinedBy(shownSearch) === undefined ? undefined : (
                  <ClearFiltersAction onPress={clearFilters} />
                )
              }
            />
          </FocusHandOff>
        ) : (
          <FocusHandOff key="events">
            <Timeline
              events={data.data.map((event) =>
                ownTimelineEventOf(event, recordOf(event)),
              )}
            />
          </FocusHandOff>
        )}
        {data !== undefined && (
          <Pagination
            page={data.meta.page}
            perPage={data.meta.per_page}
            total={data.meta.total}
            href={pageHref}
          />
        )}
      </div>
      <ResultAnnouncement state={key}>{announcement}</ResultAnnouncement>
    </>
  );
}

// The tab Activity, at its path under the path of the user. A URL with a
// search parameter that it does not accept, or with a value that it does not
// accept or gives in another form, leads to the URL that it gives that state,
// in place of the URL in the browser history (docs/behaviors.md, Invalid
// Search Parameters; docs/screen-map.md, Browser History).
export const userActivityRoute = createRoute({
  getParentRoute: () => userRoute,
  path: "activity",
  validateSearch: activitySearch,
  beforeLoad: ({ location, params }) => {
    const accepted = searchRedirect(activitySearch, location);
    if (accepted !== undefined) {
      throw redirect({
        to: "/users/$username/activity",
        params,
        ...accepted,
      });
    }
  },
  component: UserActivity,
});
