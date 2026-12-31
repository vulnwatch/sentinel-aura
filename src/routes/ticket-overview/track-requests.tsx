import {
  CircleQuestionMark,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  type LucideIcon,
} from "lucide-react";
import { useListPullRequests } from "../../api/generated/git-track-release-detection";
import {
  useListReleaseRequests,
  useListSubmissionRequests,
} from "../../api/generated/ibs-submission-tracking";
import type {
  GitPullRequestItem,
  GitPullRequestState,
  IBSRequestStateValue,
  SubmissionRequestItem,
} from "../../api/generated/model";
import { counted, type Noun } from "../../components/count";
import { Loading } from "../../components/loading";
import type { Read } from "../../components/read-view";
import { andMore, LISTED, MoreValues } from "../../components/several-values";
import { Tooltip } from "../../components/tooltip";
import { WebLink } from "../../components/web-link";

// The requests of a track, in its phases in the package tree
// (src/routes/ticket-overview/packages.tsx): the IBS requests of an IBS
// track, and the pull requests of a Git track.

// How the state of a request shows: its name, and a mark whose shape and
// color tell the open requests from the accepted and the closed ones
// (docs/design-system.md, Other Values).
interface RequestState {
  name: string;
  icon: LucideIcon;
  color: string;
}

// A request in progress.
const OPEN_REQUEST = { icon: GitPullRequest, color: "text-info-icon" };
// An accepted request, whose change took effect.
const ACCEPTED_REQUEST = { icon: GitMerge, color: "text-success-icon" };
// A request that failed, which no longer establishes progress by itself, in
// red, so that an analyst sees at once that the latest request was stopped.
const CLOSED_REQUEST = {
  icon: GitPullRequestClosed,
  color: "text-danger-icon",
};

// The states of an IBS request, as Sentinel names them (Sentinel
// docs/features/packages/ibs-submission-tracking.md, Request States): New
// and Review in progress, Accepted, and Declined, Revoked, Superseded, and
// Deleted failed (same document, Effective SR). A Map, so that a value that
// a later Sentinel release returns is looked up only among them
// (docs/conventions.md, Data Read from the API).
const IBS_REQUEST_STATES = new Map<string, RequestState>(
  Object.entries({
    new: { name: "New", ...OPEN_REQUEST },
    review: { name: "Review", ...OPEN_REQUEST },
    accepted: { name: "Accepted", ...ACCEPTED_REQUEST },
    declined: { name: "Declined", ...CLOSED_REQUEST },
    revoked: { name: "Revoked", ...CLOSED_REQUEST },
    superseded: { name: "Superseded", ...CLOSED_REQUEST },
    deleted: { name: "Deleted", ...CLOSED_REQUEST },
  } satisfies Record<IBSRequestStateValue, RequestState>),
);

// The states of a pull request of a Git track, as Sentinel names them: Open,
// a draft included, in progress; Merged; and Closed, without a merge, failed,
// since a closed pull request establishes no progress (Sentinel
// docs/features/packages/git-track-release-detection.md, Data Model,
// GitTrackPullRequest; Derivation).
const PULL_REQUEST_STATES = new Map<string, RequestState>(
  Object.entries({
    open: { name: "Open", ...OPEN_REQUEST },
    merged: { name: "Merged", ...ACCEPTED_REQUEST },
    closed: { name: "Closed", ...CLOSED_REQUEST },
  } satisfies Record<GitPullRequestState, RequestState>),
);

// A request as its place shows it: its name, such as "SR 900001" or
// "pool/fictional-zlib!21", the state as received, its state in words, and
// the address of its link.
interface ShownRequest {
  id: string;
  name: string;
  state: string;
  words: string;
  address: string;
}

// The fields of an IBS request that a line shows, which a submission request
// and a release request share.
type IbsRequest = Pick<
  SubmissionRequestItem,
  "id" | "request_number" | "state" | "superseded_by_request_number" | "ibs_url"
>;

// An IBS request, named by its kind and number, such as "SR 900001", whose
// state is its name, followed for a superseded request by the number of the
// request that replaced it, or the state as received.
function ibsRequest(abbreviation: string) {
  return (request: IbsRequest): ShownRequest => {
    const name = IBS_REQUEST_STATES.get(request.state)?.name ?? request.state;
    return {
      id: request.id,
      name: `${abbreviation} ${request.request_number}`,
      state: request.state,
      words:
        request.state === "superseded" &&
        request.superseded_by_request_number !== null
          ? `${name} by ${request.superseded_by_request_number}`
          : name,
      address: request.ibs_url,
    };
  };
}

// A pull request, named by its repository and its number, which is unique
// only within its repository, as Sentinel writes it, such as
// "pool/fictional-zlib!21" (Sentinel
// docs/features/packages/git-track-release-detection.md, How a Fix Reaches a
// Codestream), whose state is its name, or the state as received.
function pullRequest(request: GitPullRequestItem): ShownRequest {
  return {
    id: request.id,
    name: `${request.repository}!${request.number}`,
    state: request.state,
    words: PULL_REQUEST_STATES.get(request.state)?.name ?? request.state,
    address: request.url,
  };
}

// The query of the requests of one track, of the package and the codestream
// that its reference names (Sentinel
// docs/features/packages/ibs-submission-tracking.md, Package and Codestream
// Identity; docs/features/packages/git-track-release-detection.md, List Pull
// Requests), the most recently created first, and their number: the latest
// request and the ten others that "+N" names, as many as a cell of a table
// names (docs/design-system.md, Tables). They are read each time the
// popover that shows them opens, as the details of a CNA are: the query goes
// when the popover closes, and is not read again while it is open, even when
// the tab returns to the foreground (docs/behaviors.md, Loading).
function requestsQuery(packageName: string, reference: string) {
  return {
    params: {
      package_name: packageName,
      codestream_name: reference,
      sort_by: "upstream_created_at",
      sort_order: "desc",
      per_page: LISTED + 1,
    },
    options: { query: { gcTime: 0, refetchOnWindowFocus: false } },
  } as const;
}

// The mark of the state of a request, at 14 px, hidden from assistive
// technologies, which read the state with the request: git-pull-request in
// info-icon for a request in progress, git-merge in success-icon for an
// accepted one, git-pull-request-closed in danger-icon for one that failed,
// and circle-question-mark in neutral-icon for a state that the pinned
// contract does not list (docs/design-system.md, Other Values).
function RequestMark({ known }: { known: RequestState | undefined }) {
  const Icon = known?.icon ?? CircleQuestionMark;
  return (
    <Icon
      aria-hidden
      className={`size-3.5 shrink-0 ${known?.color ?? "text-neutral-icon"}`}
    />
  );
}

// The kind of a request: the kind in words, what its place says when the
// requests of the kind are not available, its states, and how a request
// shows.
interface RequestKind<T> {
  noun: Noun;
  failure: string;
  states: ReadonlyMap<string, RequestState>;
  shown: (request: T) => ShownRequest;
}

const SUBMISSION_REQUEST: RequestKind<IbsRequest> = {
  noun: { one: "submission request", other: "submission requests" },
  failure: "The submission requests aren't available.",
  states: IBS_REQUEST_STATES,
  shown: ibsRequest("SR"),
};

const RELEASE_REQUEST: RequestKind<IbsRequest> = {
  noun: { one: "release request", other: "release requests" },
  failure: "The release requests aren't available.",
  states: IBS_REQUEST_STATES,
  shown: ibsRequest("RR"),
};

// A package pull request: the maintainer submits the fix to the repository
// of the package (Sentinel
// docs/features/packages/git-track-release-detection.md, List Pull Requests).
const PACKAGE_PULL_REQUEST: RequestKind<GitPullRequestItem> = {
  noun: { one: "package pull request", other: "package pull requests" },
  failure: "The package pull requests aren't available.",
  states: PULL_REQUEST_STATES,
  shown: pullRequest,
};

// A codestream pull request: the fix enters the codestream (same document).
const CODESTREAM_PULL_REQUEST: RequestKind<GitPullRequestItem> = {
  noun: { one: "codestream pull request", other: "codestream pull requests" },
  failure: "The codestream pull requests aren't available.",
  states: PULL_REQUEST_STATES,
  shown: pullRequest,
};

// A request on a line of the requests of a phase, its name and its state
// joined by the separator.
function line(request: ShownRequest, separator: string): string {
  return `${request.name}${separator}${request.words}`;
}

interface RequestCellProps<T> {
  read: Read<{ data: readonly T[]; meta: { total: number } }>;
  kind: RequestKind<T>;
  // What the place says without requests, or nothing.
  empty: string | undefined;
}

// The most recently created request of a track in a phase: the mark of its
// state, then its name, such as "SR 900001" or "pool/fictional-zlib!21",
// which wraps at any character where it is longer than its place, as a link
// to it on its site, 24 px high, whose tooltip states its state and
// whose accessible name states it after the name, such as "SR 900001,
// Review"; then, 6 px later, "+N", the number of the others, whose tooltip
// lists the requests with their state (docs/design-system.md, Tables). While
// they load, the loading indicator takes their place, and when their read
// fails, the line of the failure in fg-muted, such as "The submission
// requests aren't available.", which a status region announces, since the
// popover holds the focus, as the details of a popover of a name do
// (docs/design-system.md, Menus, Popovers, and Tooltips); opening the
// popover again reads them again. Without requests, the place says what
// empty says, or nothing.
function RequestCell<T>({ read, kind, empty }: RequestCellProps<T>) {
  const list = read.data;
  const requests = (list?.data ?? []).map(kind.shown);
  const [latest] = requests;
  const total = list?.meta.total ?? 0;
  const others = requests
    .slice(1, LISTED + 1)
    .map((request) => line(request, ", "));
  const unnamed = andMore(total - 1 - LISTED);
  if (unnamed !== undefined) {
    others.push(unnamed);
  }
  return (
    <>
      <output className="block">
        {list === undefined && read.status === "error" && (
          <span className="flex min-h-6 items-center text-fg-muted">
            {kind.failure}
          </span>
        )}
      </output>
      {list === undefined && read.status === "pending" && <Loading inValue />}
      {list !== undefined && latest === undefined && empty !== undefined && (
        <span className="text-fg-muted">{empty}</span>
      )}
      {latest !== undefined && (
        <span className="inline-flex items-center gap-1 wrap-anywhere">
          <RequestMark known={kind.states.get(latest.state)} />
          <Tooltip placement="top" text={latest.words}>
            <WebLink address={latest.address} tall detail={latest.words}>
              {latest.name}
            </WebLink>
          </Tooltip>
          {total > 1 && (
            <span className="ms-0.5">
              <MoreValues
                count={total - 1}
                label={`${counted(total - 1, {
                  one: `more ${kind.noun.one}`,
                  other: `more ${kind.noun.other}`,
                })}: ${others.join("; ")}`}
                heading={counted(total, kind.noun)}
                values={requests
                  .slice(0, LISTED)
                  .map((request) => line(request, " · "))}
                more={andMore(total - LISTED)}
              />
            </span>
          )}
        </span>
      )}
    </>
  );
}

interface TrackRequestsProps {
  ticketId: string;
  packageName: string;
  reference: string;
  empty?: string;
}

// The submission requests of an IBS track, from List Submission Requests,
// `GET /api/v1/tickets/{ticket_id}/submission-requests` (Sentinel
// docs/features/packages/ibs-submission-tracking.md, List Submission
// Requests).
export function SubmissionRequests({
  ticketId,
  packageName,
  reference,
  empty,
}: TrackRequestsProps) {
  const { params, options } = requestsQuery(packageName, reference);
  const read = useListSubmissionRequests(ticketId, params, options);
  return <RequestCell read={read} kind={SUBMISSION_REQUEST} empty={empty} />;
}

// The release requests of an IBS track, from List Release Requests,
// `GET /api/v1/tickets/{ticket_id}/release-requests` (same document, List
// Release Requests).
export function ReleaseRequests({
  ticketId,
  packageName,
  reference,
  empty,
}: TrackRequestsProps) {
  const { params, options } = requestsQuery(packageName, reference);
  const read = useListReleaseRequests(ticketId, params, options);
  return <RequestCell read={read} kind={RELEASE_REQUEST} empty={empty} />;
}

// The package pull requests of a Git track, from List Pull Requests,
// `GET /api/v1/tickets/{ticket_id}/pull-requests`, with
// `pull_request_type=package` (Sentinel
// docs/features/packages/git-track-release-detection.md, List Pull Requests).
export function PackagePullRequests({
  ticketId,
  packageName,
  reference,
  empty,
}: TrackRequestsProps) {
  const { params, options } = requestsQuery(packageName, reference);
  const read = useListPullRequests(
    ticketId,
    { ...params, pull_request_type: "package" },
    options,
  );
  return <RequestCell read={read} kind={PACKAGE_PULL_REQUEST} empty={empty} />;
}

// The codestream pull requests of a Git track, from List Pull Requests, with
// `pull_request_type=codestream` (same document).
export function CodestreamPullRequests({
  ticketId,
  packageName,
  reference,
  empty,
}: TrackRequestsProps) {
  const { params, options } = requestsQuery(packageName, reference);
  const read = useListPullRequests(
    ticketId,
    { ...params, pull_request_type: "codestream" },
    options,
  );
  return (
    <RequestCell read={read} kind={CODESTREAM_PULL_REQUEST} empty={empty} />
  );
}
