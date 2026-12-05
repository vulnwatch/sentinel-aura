import { keepPreviousData } from "@tanstack/react-query";
import {
  createRoute,
  linkOptions,
  redirect,
  useNavigate,
} from "@tanstack/react-router";
import { CircleX, Plus } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { z } from "zod";
import { useListAllApiKeys, useListMyApiKeys } from "../api/generated/api-keys";
import type {
  ApiKeyData,
  ApiKeySortField,
  PaginationMeta,
  UserDirectoryData,
} from "../api/generated/model";
import { AbsentValue } from "../components/absent-value";
import { Button } from "../components/button";
import { ButtonLink } from "../components/button-link";
import { useMounted, useOutcomeAfterRead } from "../components/change-outcome";
import { COUNT, counted } from "../components/count";
import {
  DataTable,
  EmptyState,
  type TableColumn,
  type TableSort,
} from "../components/data-table";
import { DateTime } from "../components/date-time";
import {
  ClearFilters,
  ClearFiltersAction,
  Filters,
  FilterSelect,
  type SelectOption,
} from "../components/filters";
import { IconButton } from "../components/icon-button";
import { Pagination } from "../components/pagination";
import { dataShown, type Read } from "../components/read-view";
import {
  ResultAnnouncement,
  useChangedSinceOpened,
} from "../components/result-announcement";
import { useRowFocusAfterRemoval } from "../components/row-focus";
import { FocusHandOff } from "../components/screen-heading";
import { Actor } from "../components/user";
import { UserLink } from "../components/user-preview";
import {
  LAST_PAGE,
  searchRedirect,
  stringifySearch,
  wholeNumberParam,
} from "../search-params";
import { useSignedInUser } from "../session-gate";
import { userRoute, useShownUser } from "./user";
import { CreateDialog } from "./user-api-keys/create-dialog";
import { RevokeDialog } from "./user-api-keys/revoke-dialog";
import {
  apiKeysRecord,
  isRevocable,
  REVOKE,
  STATUSES,
  statusName,
  type KnownStatus,
} from "./user-api-keys/shared";

// The tab API keys of the page of a user (docs/screens/user.md, API keys):
// the API keys of the user, from List My API Keys on the signed-in user's own
// page, who also creates and revokes them, and from List All API Keys for
// another user, whose keys a user who holds manage_users revokes (Sentinel
// docs/features/identity/api-key-management.md, API).

// The keys of a page (Sentinel docs/api-spec.md, Pagination).
const PER_PAGE = 20;

// --------------------------------------------------------------------------
// The search parameters (docs/screens/user.md, Navigation).

// The columns by which the user sorts the keys, with the field by which
// Sentinel sorts them; each sorts first in descending order, the newest
// first, as Sentinel sorts by default (Sentinel
// docs/features/identity/api-key-management.md, API).
const SORT_COLUMNS = ["created", "last-used"] as const;
type SortColumn = (typeof SORT_COLUMNS)[number];

const SORT_FIELDS = {
  created: "created_at",
  "last-used": "last_used_at",
} as const satisfies Record<SortColumn, ApiKeySortField>;

function isSortColumn(column: string): column is SortColumn {
  return SORT_COLUMNS.some((each) => each === column);
}

const apiKeysParams = z.object({
  status: z.enum(STATUSES).optional().catch(undefined),
  // A sorting that the tab does not accept also removes its order.
  sort: z.enum(SORT_COLUMNS).nullable().optional().catch(null),
  order: z.enum(["asc", "desc"]).optional().catch(undefined),
  page: wholeNumberParam(LAST_PAGE),
});

// The parameters in the form that the tab gives them: without the sorting
// by Created, the tab's own, without the descending order, the first of each
// column, and without the order of a sorting that the tab does not accept,
// and without the first page (docs/behaviors.md, Invalid Search Parameters).
type ApiKeysSearch = z.output<typeof apiKeysParams>;

const apiKeysSearch = apiKeysParams.transform((search): ApiKeysSearch => ({
  status: search.status,
  sort: search.sort === "last-used" ? search.sort : undefined,
  order:
    search.sort === null || search.order === "desc" ? undefined : search.order,
  page: search.page === 1 ? undefined : search.page,
}));

// The column that sorts the keys, and the direction.
interface Sorting {
  column: SortColumn;
  order: "asc" | "desc";
}

function sortingOf(search: ApiKeysSearch): Sorting {
  return { column: search.sort ?? "created", order: search.order ?? "desc" };
}

function tableSortOf({ column, order }: Sorting): TableSort {
  return { column, direction: order === "asc" ? "ascending" : "descending" };
}

// The query parameters of a read of the keys, those of List My API Keys,
// which List All API Keys shares.
function paramsOf(search: ApiKeysSearch) {
  const { column, order } = sortingOf(search);
  return {
    status: search.status,
    page: search.page ?? 1,
    per_page: PER_PAGE,
    sort_by: SORT_FIELDS[column],
    sort_order: order,
  };
}

// --------------------------------------------------------------------------
// The table

// A page of keys, as both reads return it.
interface KeysPage {
  data: readonly ApiKeyData[];
  meta: PaginationMeta;
}

interface NameCellProps {
  apiKey: ApiKeyData;
}

// A key: its name, at weight 500, and below it, in monospace, text-13,
// fg-muted, its prefix, the first characters of the key, by which the user
// tells which key a script holds. Both break where they are longer than their
// column. It carries the id of the key, by which the tab finds its row again.
function NameCell({ apiKey }: NameCellProps) {
  return (
    <div
      data-api-key-id={apiKey.id}
      className="flex flex-col items-start gap-0.5"
    >
      <span className="font-medium wrap-anywhere">{apiKey.name}</span>
      <code className="font-mono text-13 wrap-anywhere text-fg-muted">
        {apiKey.prefix}
      </code>
    </div>
  );
}

// When the key was revoked, and below it who revoked it, in the full form at
// the small size with a link to their page, or System when Sentinel records
// no user, as after a revocation by the CLI or by the deactivation of the
// owner from the CLI or an external sync (Sentinel
// docs/features/identity/api-key-management.md, Lifecycle and Retention;
// docs/behaviors.md, Representation of a User); a key that is not revoked
// shows an absent value.
function RevokedCell({ apiKey }: NameCellProps) {
  if (apiKey.revoked_at === null) {
    return <AbsentValue />;
  }
  return (
    <div className="flex flex-col items-start gap-0.5">
      <DateTime value={apiKey.revoked_at} />
      {apiKey.revoked_by === null ? (
        <Actor actor={null} />
      ) : (
        <UserLink user={apiKey.revoked_by} />
      )}
    </div>
  );
}

// The columns of the table: the key, which names its row, with its prefix;
// its status; when it was created, last used, and expires, the times that
// it has not show "Never"; when and by whom it was revoked; and, to a user
// who can revoke it, Revoke at the end of the row of a key that is not
// revoked (docs/design-system.md, Tables). The user sorts the keys by Created
// and by Last used.
function columnsOf(
  rows: readonly ApiKeyData[],
  revoke: ((apiKey: ApiKeyData, index: number) => void) | undefined,
): TableColumn<ApiKeyData>[] {
  const columns: TableColumn<ApiKeyData>[] = [
    {
      id: "name",
      name: "Name",
      isRowHeader: true,
      grows: true,
      wraps: true,
      render: (apiKey) => <NameCell apiKey={apiKey} />,
    },
    {
      id: "status",
      name: "Status",
      render: (apiKey) => statusName(apiKey.status),
    },
    {
      id: "created",
      name: "Created",
      allowsSorting: true,
      render: (apiKey) => <DateTime value={apiKey.created_at} />,
    },
    {
      id: "last-used",
      name: "Last used",
      allowsSorting: true,
      render: (apiKey) =>
        apiKey.last_used_at === null ? (
          <AbsentValue name="Never" />
        ) : (
          <DateTime value={apiKey.last_used_at} />
        ),
    },
    {
      id: "expires",
      name: "Expires",
      render: (apiKey) =>
        apiKey.expires_at === null ? (
          <AbsentValue name="Never" />
        ) : (
          <DateTime value={apiKey.expires_at} />
        ),
    },
    {
      id: "revoked",
      name: "Revoked",
      wraps: true,
      render: (apiKey) => <RevokedCell apiKey={apiKey} />,
    },
  ];
  if (revoke === undefined) {
    return columns;
  }
  return [
    ...columns,
    {
      id: "actions",
      name: "Actions",
      hidesName: true,
      // 14 px before the button, which with the padding of the cell leave it
      // 24 px of its own: once the button has had the focus, React Aria's
      // table makes the cell its tab stop, and so a target of its own, which
      // needs that room beside it (WCAG 2.5.8, Target Size (Minimum)).
      render: (apiKey) =>
        isRevocable(apiKey.status) ? (
          <div className="flex justify-end ps-3.5 text-fg-muted">
            <IconButton
              size="small"
              icon={CircleX}
              label={`${REVOKE} ${apiKey.name}`}
              tooltip="Revoke"
              onPress={() => {
                revoke(
                  apiKey,
                  rows.findIndex((row) => row.id === apiKey.id),
                );
              }}
            />
          </div>
        ) : null,
    },
  ];
}

// The id of a key, which identifies its row.
function keyId(apiKey: ApiKeyData): string {
  return apiKey.id;
}

// The Revoke of the row of a key, which takes the focus after Revoke of the
// row before it, or null without one.
function revokeIn(row: HTMLElement): HTMLElement | null {
  return row.querySelector<HTMLElement>(`button[aria-label^="${REVOKE}"]`);
}

// --------------------------------------------------------------------------
// The list

// The value of the status filter without one.
const ANY_STATUS = "any";

const STATUS_OPTIONS: readonly SelectOption<KnownStatus | typeof ANY_STATUS>[] =
  [
    { value: ANY_STATUS, text: "Any status", label: "Any status" },
    ...STATUSES.map((status) => ({
      value: status,
      text: statusName(status),
      label: statusName(status),
    })),
  ];

// The empty state of a page without keys (docs/behaviors.md, Empty States).
function emptyMessage({ meta }: KeysPage, search: ApiKeysSearch): string {
  if (meta.total > 0) {
    return "There are no API keys on this page.";
  }
  return search.status === undefined
    ? "No API keys."
    : "No API keys match the filters.";
}

// What the table shows, in words, which assistive technologies announce
// after another page, filter, or sorting (docs/behaviors.md, Accessibility,
// Focus after a navigation).
function resultText(list: KeysPage, search: ApiKeysSearch): string {
  const { data, meta } = list;
  if (data.length === 0) {
    return emptyMessage(list, search);
  }
  if (meta.total <= meta.per_page) {
    return counted(meta.total, { one: "API key", other: "API keys" });
  }
  const first = (meta.page - 1) * meta.per_page + 1;
  const last = first + data.length - 1;
  return `${COUNT.format(first)}–${COUNT.format(last)} of ${COUNT.format(meta.total)} API keys`;
}

// The search parameters of the data that the table shows, which stays while
// other data loads, and which its empty state and its pagination keep.
function useShownSearch(
  read: { dataUpdatedAt: number; isPlaceholderData: boolean },
  search: ApiKeysSearch,
): ApiKeysSearch {
  const [shown, setShown] = useState({ at: 0, search });
  if (!read.isPlaceholderData && read.dataUpdatedAt !== shown.at) {
    setShown({ at: read.dataUpdatedAt, search });
  }
  return shown.search;
}

// A key that Revoke revokes, with its place in the table, which the focus
// takes once a read no longer shows its Revoke (useRowFocusAfterRemoval).
interface Revoking {
  apiKey: ApiKeyData;
  index: number;
}

interface ApiKeyListProps {
  // The user whose keys the tab shows.
  user: UserDirectoryData;
  // Whether they are the signed-in user's own keys.
  own: boolean;
  // Whether the signed-in user can revoke them.
  revokes: boolean;
  read: Read<KeysPage> & {
    dataUpdatedAt: number;
    errorUpdatedAt: number;
  };
}

// The keys of the user: at the end of the toolbar above them, a line that
// says who creates them, then Create API key on the signed-in user's own
// page, then Filters, by status, and Clear filters while the filter applies,
// which comes last (docs/design-system.md, Lists); then a page of the keys as
// a table across the width of the tab, which the user sorts by Created and by
// Last used, and the pagination below it (docs/design-system.md, Tables). A
// change of the page, the filter, or the sorting announces what the table
// shows. The outcome of Revoke is announced once a read of the keys after it
// arrives, or shows in the message area when that read fails, or when the
// filter hides the revoked key (useOutcomeAfterRead). The focus follows
// docs/behaviors.md (Accessibility, Focus after an action): after Revoke, it
// moves to the row of the revoked key, which no longer offers Revoke, or,
// when the filter hides the key, to the Revoke of the row that takes its
// place, or to that row when it has none, or to Create API key, or to the
// screen's heading, when no row follows; and when a read removes the row
// that holds it, it moves to the screen's heading.
function ApiKeyList({ user, own, revokes, read }: ApiKeyListProps) {
  const search = userApiKeysRoute.useSearch();
  const navigate = useNavigate();
  const { username } = user;
  // The filter that applies as Revoke ends, which the user can change while
  // it is in progress, such as with back.
  const applies = useRef(search);
  useLayoutEffect(() => {
    applies.current = search;
  }, [search]);
  // Whether the tab is still on the page as a change ends: once the user has
  // left it, the change shows its outcome itself (useChangeOutcome).
  const mounted = useMounted();
  const shownSearch = useShownSearch(read, search);
  const sort = tableSortOf(sortingOf(search));
  const shown = dataShown(read);
  const rows = shown?.data;

  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<Revoking>();
  const create = useRef<HTMLDivElement>(null);
  const keys = useRef<HTMLDivElement>(null);
  const record = useMemo(() => apiKeysRecord(user), [user]);
  const outcome = useOutcomeAfterRead(read, record);
  const fallback = useCallback(
    () =>
      create.current?.querySelector("button") ??
      document.querySelector<HTMLElement>("h1"),
    [],
  );
  const rowFocus = useRowFocusAfterRemoval({
    container: keys,
    rows,
    rowId: keyId,
    attribute: "data-api-key-id",
    control: revokeIn,
    fallback,
    read,
  });
  const revoke = useMemo(
    () =>
      revokes
        ? (apiKey: ApiKeyData, index: number) => {
            setRevoking({ apiKey, index });
          }
        : undefined,
    [revokes],
  );
  const columns = useMemo(() => columnsOf(rows ?? [], revoke), [rows, revoke]);

  const to = "/users/$username/api-keys" as const;
  const refine = (change: Partial<ApiKeysSearch>) => {
    void navigate({
      from: to,
      to,
      params: { username },
      search: (previous) => ({ ...previous, ...change, page: undefined }),
    });
  };
  const clearFilters = () => {
    refine({ status: undefined });
  };
  // Pressing the header of the other column sorts by it in its first
  // direction, descending, and pressing the header of the column that sorts
  // the keys, Created by default, reverses the direction. The schema leaves
  // out of the URL the sorting by Created and the descending order.
  const sortBy = (id: string) => {
    if (!isSortColumn(id)) {
      return;
    }
    const current = sortingOf(search);
    const order =
      id !== current.column || current.order === "asc" ? "desc" : "asc";
    refine({ sort: id, order });
  };
  const pageHref = (target: number) =>
    linkOptions({
      to,
      params: { username },
      search: { ...shownSearch, page: target === 1 ? undefined : target },
    });
  const openCreate = () => {
    setCreating(true);
  };

  // A change of the page, the filter, or the sorting announces what the
  // table shows, once it shows it; the tab as it opens does not
  // (docs/behaviors.md, Accessibility, Focus after a navigation).
  const key = stringifySearch(search);
  const changed = useChangedSinceOpened(key);
  const announcement =
    changed &&
    read.status === "success" &&
    !read.isPlaceholderData &&
    read.data !== undefined
      ? resultText(read.data, search)
      : "";

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p className="me-auto max-w-180 min-w-0 grow basis-60 pe-2 text-14 text-fg-muted">
          {own
            ? "Scripts that use one of your API keys act as you, with your roles."
            : "Only the owner of an API key can create it."}
        </p>
        {own && (
          <div ref={create}>
            <Button size="small" icon={Plus} onPress={openCreate}>
              Create API key
            </Button>
          </div>
        )}
        <Filters applied={search.status === undefined ? 0 : 1}>
          <FilterSelect
            label="Status"
            groups={[STATUS_OPTIONS]}
            selected={search.status ?? ANY_STATUS}
            unlisted={null}
            onChange={(status) => {
              refine({ status: status === ANY_STATUS ? undefined : status });
            }}
          />
        </Filters>
        {search.status !== undefined && <ClearFilters onPress={clearFilters} />}
      </div>
      <div ref={keys} className="mt-4">
        <DataTable
          read={read}
          label="API keys"
          columns={columns}
          rows={(data) => data.data}
          rowId={keyId}
          sort={sort}
          onSort={sortBy}
          renderEmpty={(data) => (
            <EmptyState
              message={emptyMessage(data, shownSearch)}
              action={
                data.meta.total > 0 ? (
                  <ButtonLink href={pageHref(1)}>
                    Go to the first page
                  </ButtonLink>
                ) : shownSearch.status !== undefined ? (
                  <ClearFiltersAction onPress={clearFilters} />
                ) : own ? (
                  <FocusHandOff>
                    <Button icon={Plus} onPress={openCreate}>
                      Create API key
                    </Button>
                  </FocusHandOff>
                ) : undefined
              }
            />
          )}
        />
        {shown !== undefined && (
          <Pagination
            page={shown.meta.page}
            perPage={shown.meta.per_page}
            total={shown.meta.total}
            href={pageHref}
          />
        )}
      </div>
      <ResultAnnouncement state={key}>{announcement}</ResultAnnouncement>
      {outcome.region}
      {creating && (
        <CreateDialog
          record={record}
          onClose={() => {
            setCreating(false);
          }}
        />
      )}
      {revoking !== undefined && (
        <RevokeDialog
          apiKey={revoking.apiKey}
          own={own}
          record={record}
          onClose={() => {
            setRevoking(undefined);
          }}
          onDone={(text) => {
            if (!mounted.current) {
              return;
            }
            rowFocus.deleted(revoking.apiKey.id, revoking.index);
            setRevoking(undefined);
            // A key that the filter hides once revoked leaves the table, so
            // its outcome shows in the message area (docs/behaviors.md,
            // Outcome of a Change).
            const status = applies.current.status;
            outcome.after(text, status !== undefined && status !== "revoked");
          }}
        />
      )}
    </>
  );
}

interface KeysProps {
  user: UserDirectoryData;
}

// The signed-in user's own keys, from List My API Keys,
// GET /api/v1/api-keys, which they create and revoke (Sentinel
// docs/features/identity/api-key-management.md, List My API Keys). A read
// of another page, filter, or sorting keeps the keys shown until it arrives.
function OwnApiKeys({ user }: KeysProps) {
  const search = userApiKeysRoute.useSearch();
  const read = useListMyApiKeys(paramsOf(search), {
    query: { placeholderData: keepPreviousData },
  });
  return <ApiKeyList user={user} own revokes read={read} />;
}

// The keys of another user, from List All API Keys,
// GET /api/v1/admin/api-keys, with the owner's id, which a user who holds
// manage_users revokes but cannot create (Sentinel
// docs/features/identity/api-key-management.md, List All API Keys; Revoke
// API Key). Its read needs manage_users, so the tab reads them again when a
// read of the signed-in user changes it, and the new read replaces the
// refusal of the earlier one (docs/behaviors.md, Loading).
function OthersApiKeys({ user }: KeysProps) {
  const search = userApiKeysRoute.useSearch();
  const manages =
    useSignedInUser()?.capabilities.includes("manage_users") === true;
  const read = useListAllApiKeys(
    { ...paramsOf(search), owner: user.id },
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
  return <ApiKeyList user={user} own={false} revokes={manages} read={read} />;
}

// The tab, with the keys of the user that the page shows: the signed-in
// user's own, by their id, or another user's.
function UserApiKeys() {
  const user = useShownUser();
  const own = useSignedInUser()?.id === user.id;
  return own ? <OwnApiKeys user={user} /> : <OthersApiKeys user={user} />;
}

// The tab API keys, at its path under the path of the user. A URL with a
// search parameter that it does not accept, or with a value that it does not
// accept or gives in another form, leads to the URL that it gives that state,
// in place of the URL in the browser history (docs/behaviors.md, Invalid
// Search Parameters; docs/screen-map.md, Browser History).
export const userApiKeysRoute = createRoute({
  getParentRoute: () => userRoute,
  path: "api-keys",
  validateSearch: apiKeysSearch,
  beforeLoad: ({ location, params }) => {
    const accepted = searchRedirect(apiKeysSearch, location);
    if (accepted !== undefined) {
      throw redirect({ to: "/users/$username/api-keys", params, ...accepted });
    }
  },
  component: UserApiKeys,
});
