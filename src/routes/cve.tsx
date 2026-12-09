import { createRoute, linkOptions, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useGetCve } from "../api/generated/cves";
import { cveIdFormatCheck } from "../components/cve-id";
import { Loading } from "../components/loading";
import { NotFound } from "../components/not-found";
import { ScreenRead } from "../components/read-view";
import { ScreenHeading, useKeepScreen } from "../components/screen-heading";
import { isTicketId } from "../components/ticket-id";
import { rootRoute } from "./root";

// The address of a CVE, /cves/{cve_id} (docs/screen-map.md, Contract URLs):
// it reads the CVE with Get CVE (Sentinel
// docs/features/tickets/cve-tracking.md, Get CVE) and leads to the Ticket
// screen of its Ticket, in place of itself in the browser history
// (docs/screen-map.md, Browser History). It shows no screen of its own.

// The CVE ID of the address: the address with its prefix in capitals, as the
// contract writes it, so that a person who types cve-2099-1234 reaches the
// Ticket of CVE-2099-1234, when it has the form that the contract declares
// (Sentinel docs/api-spec.md, CVE Identifier Resolution), or undefined for
// any other address, which shows Not found without a request
// (docs/behaviors.md, Missing and Inaccessible Records).
export function cveIdOfAddress(address: string): string | undefined {
  const cveId = /^cve-/i.test(address)
    ? `CVE-${address.slice("CVE-".length)}`
    : address;
  return cveIdFormatCheck(cveId) === undefined ? cveId : undefined;
}

interface CveReadProps {
  cveId: string;
}

// The read of the CVE, which shows as the Ticket screen shows while it reads
// its Ticket: the heading Ticket, which also titles the page, and the
// loading indicator in place of the content (docs/behaviors.md, Loading),
// without the tabs, whose paths need the identifier of the Ticket. Its
// failure replaces it as that of the read of a screen, and a CVE that does
// not exist or that the user cannot see shows Not found (docs/behaviors.md,
// Where Errors Appear; Missing and Inaccessible Records); so does a CVE
// without a Ticket, or whose Ticket has no identifier of the form that the
// contract declares. Once the CVE names its Ticket, the Ticket screen takes
// the place of the address in the browser history, with the same search
// parameters and anchor, which it then removes where it does not accept them
// (docs/screens/ticket.md, Navigation). The focus stays where it is, as the
// screen stays the Ticket screen (docs/behaviors.md, Accessibility, Focus
// after a navigation; src/components/screen-heading.tsx): where the heading
// Ticket holds it, the heading Ticket of the Ticket screen takes it.
// The address reads the CVE each time it opens, so that its outcome follows
// the CVE as Sentinel describes it then, rather than an earlier read of it,
// such as one without a Ticket before a Ticket was created for it: the query
// goes when the address leaves.
function CveRead({ cveId }: CveReadProps) {
  const read = useGetCve(cveId, { query: { gcTime: 0 } });
  const router = useRouter();
  const keepScreen = useKeepScreen();
  const named = read.data?.data.ticket?.ticket_id;
  // The identifier of the Ticket to which the address leads, if any.
  const ticketId = named !== undefined && isTicketId(named) ? named : undefined;
  useEffect(() => {
    if (ticketId === undefined) {
      return;
    }
    const destination = linkOptions({
      to: "/tickets/$ticketId",
      params: { ticketId },
    });
    // The CVE is read anew each time the address opens, so it arrives once
    // the router has shown the address, whose screen the Ticket screen keeps.
    keepScreen(router.buildLocation(destination).pathname);
    void router.navigate({
      ...destination,
      search: true,
      hash: true,
      replace: true,
    });
  }, [ticketId, router, keepScreen]);
  if (read.data !== undefined && ticketId === undefined) {
    return <NotFound />;
  }
  return (
    <ScreenRead
      read={read}
      renderFrame={(place) => (
        <>
          <div className="flex min-h-9 items-center">
            <ScreenHeading>Ticket</ScreenHeading>
          </div>
          <div className="mt-6">{place}</div>
        </>
      )}
      renderPlace={() => <Loading />}
    />
  );
}

// The address of a CVE, whose CVE ID the router gives decoded.
function CveAddress() {
  const { cveId } = cveRoute.useParams();
  const parsed = cveIdOfAddress(cveId);
  return parsed === undefined ? <NotFound /> : <CveRead cveId={parsed} />;
}

export const cveRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/cves/$cveId",
  component: CveAddress,
});
