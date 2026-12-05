import { getLocalTimeZone, today } from "@internationalized/date";
import { keepPreviousData } from "@tanstack/react-query";
import {
  createRoute,
  linkOptions,
  redirect,
  useNavigate,
} from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { z } from "zod";
import {
  useListIdentityAuditEvents,
  useListMyIdentityAuditEvents,
} from "../api/generated/identity-audit-log";
import type { PaginationMeta, UserDirectoryData } from "../api/generated/model";
import { ButtonLink } from "../components/button-link";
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
import { Loading, UpdatingBar } from "../components/loading";
import { Pagination } from "../components/pagination";
import { dataPlace, useShownSearch, type Read } from "../components/read-view";
import {
  ResultAnnouncement,
  useChangedSinceOpened,
} from "../components/result-announcement";
import { FocusHandOff } from "../components/screen-heading";
import { Timeline } from "../components/timeline";
import {
  dateParam,
  LAST_PAGE,
  searchRedirect,
  stringifySearch,
  valueListParam,
  wholeNumberParam,
} from "../search-params";
import { useSignedInUser } from "../session-gate";
import { userRoute, useShownUser } from "./user";
import {
  KIND_IDS,
  KIND_OPTIONS,
  timelineEventOf,
  typesOf,
  type IdentityEvent,
} from "./user-identity-audit-log/events";

// The tab Identity audit log of the page of a user (docs/screens/user.md,
// Identity audit log): the identity events of the user's account, as a
// timeline (docs/design-system.md, Timelines), from List My Identity Audit
// Events on the signed-in user's own page, and from List Identity Audit
// Events with the user as the target for a user who holds manage_users on
// the page of another user (Sentinel
// docs/features/identity/identity-audit-log.md, API), which the user filters
// by kind and period.

// The events of a page.
const PER_PAGE = 50;
// The first date of the period, in the URL and in its fields
// (docs/screens/user.md, Navigation; Identity audit log); its last date in
// the URL is the last day of a date field (src/components/date-field.tsx).
const FIRST_DAY = "1970-01-01";

// --------------------------------------------------------------------------
// The search parameters (docs/screens/user.md, Navigation).

const periodDateParam = dateParam(FIRST_DAY, LAST_DAY.toString());

const identityAuditLogParams = z.object({
  kind: valueListParam(KIND_IDS),
  from: periodDateParam,
  to: periodDateParam,
  page: wholeNumberParam(LAST_PAGE),
});

type IdentityAuditLogSearch = z.output<typeof identityAuditLogParams>;

// The parameters in the form that the tab gives them: without the first
// page, and without a range whose start follows its end (docs/behaviors.md,
// Invalid Search Parameters).
const identityAuditLogSearch = identityAuditLogParams.transform(
  (search): IdentityAuditLogSearch => {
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
  },
);

// The number of the filters that apply.
function filtersApplied(search: IdentityAuditLogSearch): number {
  return [search.kind, search.from ?? search.to].filter(
    (value) => value !== undefined,
  ).length;
}

// The query parameters of a read of the events, those of List My Identity
// Audit Events, which List Identity Audit Events shares.
function paramsOf(search: IdentityAuditLogSearch) {
  return {
    event_type: typesOf(search.kind),
    ...instantsOf({ start: search.from, end: search.to }),
    page: search.page ?? 1,
    per_page: PER_PAGE,
  };
}

// --------------------------------------------------------------------------
// The tab.

// A page of events, as both reads return it.
interface EventsPage {
  data: readonly IdentityEvent[];
  meta: PaginationMeta;
}

// The empty state of a page without events (docs/behaviors.md, Empty States).
function emptyMessage(
  { meta }: EventsPage,
  search: IdentityAuditLogSearch,
): string {
  if (meta.total > 0) {
    return "There are no events on this page.";
  }
  return filtersApplied(search) > 0
    ? "No events match the filters."
    : "No events.";
}

// What the timeline shows, in words, which assistive technologies announce
// after another page or filter (docs/behaviors.md, Accessibility, Focus after
// a navigation).
function resultText(list: EventsPage, search: IdentityAuditLogSearch): string {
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

interface EventLogProps {
  // The username of the page, with which the tab leads to its pages.
  username: string;
  // Whether the events are those of the signed-in user's own account.
  own: boolean;
  read: Read<EventsPage> & { dataUpdatedAt: number };
}

// The events of the user: at the end of the toolbar above them, a line that
// says what they hold, then Filters, by kind and period, and Clear filters
// while a filter applies (docs/design-system.md, Lists); then a page of the
// events as a timeline, each with its actor, or System without one, and the
// pagination below it (docs/design-system.md, Timelines). A change of the
// page or of a filter announces what the timeline shows.
function EventLog({ username, own, read }: EventLogProps) {
  const search = userIdentityAuditLogRoute.useSearch();
  const navigate = useNavigate();
  const lastDay = today(getLocalTimeZone()).toString();
  const shownSearch = useShownSearch(read, search);

  const to = "/users/$username/identity-audit-log" as const;
  const refine = (change: Partial<IdentityAuditLogSearch>) => {
    void navigate({
      from: to,
      to,
      params: { username },
      search: (previous) => ({ ...previous, ...change, page: undefined }),
    });
  };
  const clearFilters = () => {
    void navigate({ to, params: { username }, search: {} });
  };
  const pageHref = (target: number) =>
    linkOptions({
      to,
      params: { username },
      search: { ...shownSearch, page: target === 1 ? undefined : target },
    });

  // A change of the page or of a filter announces what the timeline shows,
  // once it shows it; the tab as it opens does not (docs/behaviors.md,
  // Accessibility, Focus after a navigation).
  const key = stringifySearch(search);
  const changed = useChangedSinceOpened(key);
  const announcement =
    changed &&
    read.status === "success" &&
    !read.isPlaceholderData &&
    read.data !== undefined
      ? resultText(read.data, search)
      : "";

  const place = dataPlace(read);
  const data = place.data;

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p className="me-auto max-w-180 min-w-0 grow basis-60 pe-2 text-14 text-fg-muted">
          {own
            ? "The changes to your account and who made them. Sign-ins aren't recorded."
            : "The changes to this user's account and who made them. Sign-ins aren't recorded."}
        </p>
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
        {filtersApplied(search) > 0 && <ClearFilters onPress={clearFilters} />}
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
                ) : filtersApplied(shownSearch) > 0 ? (
                  <ClearFiltersAction onPress={clearFilters} />
                ) : undefined
              }
            />
          </FocusHandOff>
        ) : (
          <FocusHandOff key="events">
            <Timeline events={data.data.map(timelineEventOf)} />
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

interface EventsProps {
  user: UserDirectoryData;
}

// The events of the signed-in user's own account, from List My Identity
// Audit Events, GET /api/v1/users/me/audit-log (Sentinel
// docs/features/identity/identity-audit-log.md, List My Identity Audit
// Events). A read of another page or filter keeps the events shown until it
// arrives.
function OwnEvents({ user }: EventsProps) {
  const search = userIdentityAuditLogRoute.useSearch();
  const read = useListMyIdentityAuditEvents(paramsOf(search), {
    query: { placeholderData: keepPreviousData },
  });
  return <EventLog username={user.username} own read={read} />;
}

// The events of another user's account, from List Identity Audit Events,
// GET /api/v1/admin/identity/audit-log, with the user's id as the target,
// which does not change as a username can (Sentinel
// docs/features/identity/identity-audit-log.md, List Identity Audit Events).
// Its read needs manage_users, so the tab reads them again when a read of
// the signed-in user changes it, and the new read replaces the refusal of
// the earlier one (docs/behaviors.md, Loading).
function OthersEvents({ user }: EventsProps) {
  const search = userIdentityAuditLogRoute.useSearch();
  const manages =
    useSignedInUser()?.capabilities.includes("manage_users") === true;
  const read = useListIdentityAuditEvents(
    { ...paramsOf(search), target_user: user.id },
    { query: { placeholderData: keepPreviousData } },
  );
  const managedBefore = useRef(manages);
  const { refetch } = read;
  useEffect(() => {
    if (managedBefore.current !== manages) {
      managedBefore.current = manages;
      void refetch();
    }
  }, [manages, refetch]);
  return <EventLog username={user.username} own={false} read={read} />;
}

// The tab, with the events of the user that the page shows: the signed-in
// user's own, by their id, or another user's.
function UserIdentityAuditLog() {
  const user = useShownUser();
  const own = useSignedInUser()?.id === user.id;
  return own ? <OwnEvents user={user} /> : <OthersEvents user={user} />;
}

// The tab Identity audit log, at its path under the path of the user. A URL
// with a search parameter that it does not accept, or with a value that it
// does not accept or gives in another form, leads to the URL that it gives
// that state, in place of the URL in the browser history (docs/behaviors.md,
// Invalid Search Parameters; docs/screen-map.md, Browser History).
export const userIdentityAuditLogRoute = createRoute({
  getParentRoute: () => userRoute,
  path: "identity-audit-log",
  validateSearch: identityAuditLogSearch,
  beforeLoad: ({ location, params }) => {
    const accepted = searchRedirect(identityAuditLogSearch, location);
    if (accepted !== undefined) {
      throw redirect({
        to: "/users/$username/identity-audit-log",
        params,
        ...accepted,
      });
    }
  },
  component: UserIdentityAuditLog,
});
