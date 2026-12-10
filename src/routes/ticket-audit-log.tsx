import { getLocalTimeZone, today } from "@internationalized/date";
import { keepPreviousData } from "@tanstack/react-query";
import {
  createRoute,
  linkOptions,
  redirect,
  useNavigate,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { z } from "zod";
import {
  useListTicketActors,
  useListTicketEvents,
} from "../api/generated/ticket-audit-log";
import { useGetTicket } from "../api/generated/tickets";
import { ButtonLink } from "../components/button-link";
import { EmptyState } from "../components/data-table";
import { DateRangeFilter, instantsOf } from "../components/date-range-filter";
import { dayOf } from "../components/date-time";
import {
  ClearFiltersAction,
  FilterGroup,
  Filters,
  FilterSelect,
  refinedBy as refinedWith,
  type SelectOption,
} from "../components/filters";
import { Loading, UpdatingBar } from "../components/loading";
import {
  OptionsStatus,
  userOptionText,
  UserOptionLabel,
  UserSelectValue,
} from "../components/options";
import { Pagination } from "../components/pagination";
import {
  dataPlace,
  placeMessage,
  useShownSearch,
} from "../components/read-view";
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
import { timelineEventOf } from "../components/ticket-event-sentences";
import {
  emptyEventsMessage,
  eventsResultText,
  Timeline,
} from "../components/timeline";
import { Actor, type UserFields } from "../components/user";
import {
  FIRST_PERIOD_DAY,
  LAST_PAGE,
  periodDateParam,
  SEARCH_MAX_LENGTH,
  searchRedirect,
  searchTermParam,
  stringifySearch,
  userIdParam,
  valueListParam,
  wholeNumberParam,
  withoutFirstPageOrInvertedPeriod,
} from "../search-params";
import { useSignedInUser } from "../session-gate";
import { ticketRoute } from "./ticket";

// The tab Audit log of the Ticket screen (docs/screens/ticket.md, Audit log):
// the events of the Ticket as a timeline (docs/design-system.md, Timelines),
// from List Ticket Events, which the user searches and filters by actor, kind,
// and period, from List Ticket Actors (Sentinel
// docs/features/tickets/ticket-audit-log.md, List Ticket Events; List Ticket
// Actors).

// The events of a page.
const PER_PAGE = 50;

// --------------------------------------------------------------------------
// The search parameters (docs/screens/ticket.md, Navigation).

// The actor: system, or the id of a user in lower case, never a username,
// which can change (Sentinel docs/features/tickets/ticket-audit-log.md, List
// Ticket Events).
const actorParam = userIdParam("system");

const auditLogParams = z.object({
  search: searchTermParam,
  actor: actorParam,
  kind: valueListParam(KIND_IDS),
  from: periodDateParam,
  to: periodDateParam,
  page: wholeNumberParam(LAST_PAGE),
});

type AuditLogSearch = z.output<typeof auditLogParams>;

// The parameters in the form that the screen gives them.
const auditLogSearch = auditLogParams.transform((search): AuditLogSearch =>
  withoutFirstPageOrInvertedPeriod(search),
);

// The number of the filters that apply.
function filtersApplied(search: AuditLogSearch): number {
  return [search.actor, search.kind, search.from ?? search.to].filter(
    (value) => value !== undefined,
  ).length;
}

// What the user refined the events with (refinedBy).
function refinedBy(search: AuditLogSearch) {
  return refinedWith(filtersApplied(search), search.search);
}

// --------------------------------------------------------------------------
// The screen.

// The value of the actor filter without one.
const ANY_ACTOR = "any";

// An actor as an option of the filter, in the full form with the username
// and the labels, and the label You for the signed-in user: on two lines as
// an option, on one line as the value of the select.
function actorOption(actor: UserFields, you: boolean): SelectOption<string> {
  const labels = you ? ["You"] : undefined;
  return {
    value: actor.id,
    text: userOptionText(actor),
    label: <UserOptionLabel user={actor} labels={labels} />,
    shown: <UserSelectValue user={actor} labels={labels} />,
  };
}

interface ActorFilterProps {
  ticketId: string;
  selected: string | undefined;
  onChange: (actor: string | undefined) => void;
}

// The actor filter: Any actor, System, and the signed-in user with the
// label You when they acted on the Ticket; then the other users who acted on
// it, from List Ticket Actors, in its order.
function ActorFilter({ ticketId, selected, onChange }: ActorFilterProps) {
  const me = useSignedInUser();
  // The tab reads the actors; the filter shows them as they are cached.
  const actors = useListTicketActors(ticketId, { query: { enabled: false } });
  const users = actors.data?.data ?? [];
  const mine = users.find((user) => user.id === me?.id);
  const fixed: SelectOption<string>[] = [
    { value: ANY_ACTOR, text: "Any actor", label: "Any actor" },
    {
      value: "system",
      text: "System",
      // Its mark at the size of the avatars of the options.
      label: <Actor actor={null} size="medium" />,
      shown: <Actor actor={null} />,
    },
    ...(mine === undefined ? [] : [actorOption(mine, true)]),
  ];
  const others = users
    .filter((user) => user.id !== me?.id)
    .map((user) => actorOption(user, false));
  let status: ReactNode = null;
  if (actors.data === undefined) {
    status = (
      <OptionsStatus>
        {actors.status === "error" ? (
          <p>{placeMessage(actors)}</p>
        ) : (
          <Loading inValue />
        )}
      </OptionsStatus>
    );
  }
  return (
    <FilterSelect
      label="Actor"
      groups={[fixed, others]}
      status={status}
      selected={selected ?? ANY_ACTOR}
      unlisted={
        actors.status === "pending" ? (
          <Loading inValue />
        ) : (
          <span className="text-fg-muted">Unknown user</span>
        )
      }
      onChange={(value) => {
        onChange(value === ANY_ACTOR ? undefined : value);
      }}
    />
  );
}

function TicketAuditLog() {
  const { ticketId } = ticketAuditLogRoute.useParams();
  const search = ticketAuditLogRoute.useSearch();
  const navigate = useNavigate();
  const page = search.page ?? 1;
  // Whether the Ticket has arrived: until it has, a failure of the events
  // waits, so that a Ticket that the user cannot see shows Not found rather
  // than the failure of a part (docs/screens/ticket.md, States).
  const ticketShown =
    useGetTicket(ticketId, { query: { enabled: false } }).data !== undefined;

  const types = search.kind?.flatMap(
    (id) => KINDS.find((kind) => kind.id === id)?.types ?? [],
  );
  const events = useListTicketEvents(
    ticketId,
    {
      event_type: types,
      actor: search.actor,
      search: search.search,
      ...instantsOf({ start: search.from, end: search.to }),
      page,
      per_page: PER_PAGE,
    },
    { query: { placeholderData: keepPreviousData } },
  );
  // List Ticket Actors is read when the tab opens, not when Filters opens
  // the actor filter, which reads it from the cache (docs/screens/ticket.md,
  // Audit log).
  useListTicketActors(ticketId);
  // The first event of the Ticket, its ticket_created, gives the period its
  // first day, in the time zone of the browser (docs/screens/ticket.md, Audit
  // log; Sentinel docs/features/tickets/ticket-audit-log.md, Cross-Event
  // Ordering, Locking, and Rollback). Until a read of it succeeds, the period
  // takes the days from FIRST_PERIOD_DAY, and its failure shows nowhere
  // (docs/behaviors.md, Where Errors Appear).
  // As its failure shows nowhere, the screen reads it again when the tab
  // returns to the foreground also without data (src/query-client.ts).
  const created = useListTicketEvents(
    ticketId,
    { event_type: ["ticket_created"], per_page: 1 },
    { query: { refetchOnWindowFocus: true } },
  ).data?.data[0]?.created_at;
  const firstDay = created === undefined ? undefined : dayOf(created).date;
  const now = today(getLocalTimeZone()).toString();
  // Today, or a first day after it, which a clock of the browser behind
  // Sentinel's gives.
  const lastDay = firstDay !== undefined && firstDay > now ? firstDay : now;
  const shownSearch = useShownSearch(events, search);

  const refine = (change: Partial<AuditLogSearch>) => {
    void navigate({
      from: "/tickets/$ticketId/audit-log",
      to: "/tickets/$ticketId/audit-log",
      params: { ticketId },
      search: (previous) => ({ ...previous, ...change, page: undefined }),
    });
  };
  // Clear filters of the popover of Filters removes the filters, and keeps
  // the search; that of the empty state removes the search too.
  const removeFilters = () => {
    void navigate({
      from: "/tickets/$ticketId/audit-log",
      to: "/tickets/$ticketId/audit-log",
      params: { ticketId },
      search: (previous) => ({ search: previous.search }),
    });
  };
  const clearFilters = () => {
    void navigate({
      to: "/tickets/$ticketId/audit-log",
      params: { ticketId },
      search: {},
    });
  };
  const pageHref = (target: number) =>
    linkOptions({
      to: "/tickets/$ticketId/audit-log",
      params: { ticketId },
      search: { ...shownSearch, page: target === 1 ? undefined : target },
    });

  // A change of the page, the search, or a filter announces what the
  // timeline shows, once it shows it; the tab as it opens does not
  // (docs/behaviors.md, Accessibility, Focus after a navigation).
  const key = stringifySearch(search);
  const changed = useChangedSinceOpened(key);
  const announcement =
    changed && events.status === "success" && !events.isPlaceholderData
      ? eventsResultText(events.data, refinedBy(search))
      : "";

  const place = dataPlace(events);
  const failure = ticketShown ? place.failure : null;
  const waiting = place.waiting || (place.failure !== null && !ticketShown);
  const data = place.data;

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <SearchField
          placeholder="Search events"
          applied={search.search ?? ""}
          maxLength={SEARCH_MAX_LENGTH}
          onApply={(term) => {
            refine({ search: term });
          }}
        />
        <Filters applied={filtersApplied(search)} onClear={removeFilters}>
          <ActorFilter
            ticketId={ticketId}
            selected={search.actor}
            onChange={(actor) => {
              refine({ actor });
            }}
          />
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
            startDefault={firstDay}
            min={firstDay ?? FIRST_PERIOD_DAY}
            max={lastDay}
            onApply={({ start, end }) => {
              refine({ from: start, to: end });
            }}
          />
        </Filters>
      </div>
      <div className="relative mt-4">
        {place.updating && <UpdatingBar />}
        {failure ?? place.warning}
        {data === undefined ? (
          waiting && <Loading />
        ) : data.data.length === 0 ? (
          // A key of each place, so that the one that leaves the page hands
          // the focus off, rather than taking the content of the other.
          <FocusHandOff key="empty">
            <EmptyState
              message={emptyEventsMessage(
                data.meta.total,
                refinedBy(shownSearch),
              )}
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

// The tab Audit log, at its path under the path of the Ticket. A URL with a
// search parameter that it does not accept, or with a value that it does not
// accept or gives in another form, leads to the URL that it gives that state,
// in place of the URL in the browser history (docs/behaviors.md, Invalid
// Search Parameters; docs/screen-map.md, Browser History).
export const ticketAuditLogRoute = createRoute({
  getParentRoute: () => ticketRoute,
  path: "audit-log",
  validateSearch: auditLogSearch,
  beforeLoad: ({ location, params }) => {
    const accepted = searchRedirect(auditLogSearch, location);
    if (accepted !== undefined) {
      throw redirect({
        to: "/tickets/$ticketId/audit-log",
        params,
        ...accepted,
      });
    }
  },
  component: TicketAuditLog,
});
