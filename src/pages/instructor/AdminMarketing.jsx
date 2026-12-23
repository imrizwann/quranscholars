import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Megaphone,
  RefreshCw,
  Search,
  Send,
  Users,
} from "lucide-react";
import { WorkspacePage } from "@/components/lms/WorkspaceUI.jsx";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import CustomSelect from "@/components/ui/CustomSelect.jsx";
import TableScroll from "@/components/ui/TableScroll.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import PersonEmail from "@/features/emails/PersonEmail.jsx";
import { emailReason } from "@/features/emails/email-reasons.js";
import { userMessage } from "@/lib/user-messages.js";
import { ensureRegion } from "@/features/marketing/ad-tracking.js";
import { pageButtons } from "@/lib/page-buttons.js";
import {
  useGetMarketingLearnersQuery,
  useGetMarketingOverviewQuery,
  useSetLearnerAdTrackingMutation,
  useSetMetaTrackingSwitchMutation,
} from "@/services/api/marketingApi.js";
import "./admin-marketing.css";

const EVENT_LABELS = {
  CompleteRegistration: "Sign-ups",
  InitiateCheckout: "Checkouts started",
  Purchase: "Purchases",
};
const REASONS = {
  timeout: "Meta did not answer in time",
  network: "Network error",
  too_old: "Older than 7 days",
  too_many_attempts: "Gave up after 4 attempts",
};
const reasonText = (code) =>
  REASONS[code] ||
  (/^http_4\d\d/.test(code)
    ? `Meta rejected it (${code.replace("http_", "")})`
    : /^http_5\d\d/.test(code)
      ? "Meta was unavailable"
      : code);
const date = (value, time = false) =>
  value
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        ...(time && { timeStyle: "short" }),
      }).format(new Date(value))
    : "";

function QueryError({ query, label }) {
  return (
    <div className="mk-error" role="alert">
      <CircleAlert size={16} aria-hidden="true" />
      <span>{userMessage(query.error, `${label} could not be loaded.`)}</span>
      <AsyncButton
        className="cw-button"
        loading={query.isFetching}
        loadingLabel="Retrying"
        onClick={query.refetch}
      >
        Try again
      </AsyncButton>
    </div>
  );
}

// Fetches one section again, keeping the page, search and filters as they are.
function RefreshButton({ query, label }) {
  async function refresh() {
    const result = await query.refetch();
    if (result.isError)
      toast.error(
        userMessage(result.error, `${label} could not be refreshed.`),
      );
  }
  return (
    <div className="mk-refresh">
      {query.fulfilledTimeStamp && (
        <span>
          Updated{" "}
          {new Intl.DateTimeFormat(undefined, { timeStyle: "medium" }).format(
            query.fulfilledTimeStamp,
          )}
        </span>
      )}
      <button
        type="button"
        className="cw-button"
        aria-label={`Refresh ${label.toLowerCase()}`}
        aria-busy={query.isFetching || undefined}
        disabled={query.isFetching}
        onClick={refresh}
      >
        <RefreshCw size={14} aria-hidden="true" />
        <span>Refresh</span>
      </button>
    </div>
  );
}

function SetupList({ setup }) {
  const items = [
    {
      ok: setup.pixel,
      label: "Meta Pixel ID",
      help: "Set META_PIXEL_ID on the API.",
    },
    {
      ok: setup.conversionsApi,
      label: "Conversions API token",
      help: "Set META_CAPI_ACCESS_TOKEN on the API. Without it only the Pixel runs.",
    },
    {
      ok: setup.regionCheck,
      label: "Visitor region check",
      help: "Set the same GEO_COOKIE_SECRET on the API and on Vercel. Without it nobody is tracked.",
    },
    {
      ok: setup.database,
      label: "Database indexes",
      okText: " are ready",
      help: "Run npm run migrate:indexes on this database before turning tracking on.",
    },
  ];
  return (
    <ul className="mk-setup">
      {items.map((item) => (
        <li key={item.label} data-ok={item.ok || undefined}>
          {item.ok ? (
            <CheckCircle2 size={16} aria-hidden="true" />
          ) : (
            <AlertTriangle size={16} aria-hidden="true" />
          )}
          <span>
            <strong>{item.label}</strong>
            {item.ok
              ? item.okText || " is set"
              : ` ${item.okText ? "are" : "is"} missing. ${item.help}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

const regionName = (code) => {
  try {
    return new Intl.DisplayNames(undefined, { type: "region" }).of(code);
  } catch {
    return code;
  }
};

// Confirms, with tracking still off, that Vercel and the API share the secret.
function BrowserCheck({ browser }) {
  if (!browser) return null;
  let text;
  let ok = false;
  if (browser.verified) {
    ok = true;
    text = `Your browser was located in ${regionName(browser.country)} by the website, and the API trusted it. Visitors there ${browser.wouldTrack ? "would be" : "would not be"} tracked.`;
  } else if (browser.developmentCountry)
    text = `Local development: the API assumes ${regionName(browser.country)} (META_DEV_COUNTRY).`;
  else if (browser.cookiePresent)
    text =
      "Your browser has a region cookie the API could not verify. GEO_COOKIE_SECRET differs between Vercel and the API.";
  else
    text =
      "No region cookie yet. Open the home page in this browser, then reload this page. If it stays like this, check GEO_COOKIE_SECRET and GEO_COOKIE_DOMAIN on Vercel.";
  return (
    <p className="mk-note" data-tone={ok ? undefined : "warning"}>
      {ok ? (
        <CheckCircle2 size={15} aria-hidden="true" />
      ) : (
        <AlertTriangle size={15} aria-hidden="true" />
      )}
      <span>
        <strong>Your browser: </strong>
        {text}
      </span>
    </p>
  );
}

function TrackingSwitch({ overview }) {
  const [save, saving] = useSetMetaTrackingSwitchMutation();
  const on = overview.switch.enabled;
  const ready =
    overview.setup.pixel &&
    overview.setup.regionCheck &&
    overview.setup.database !== false;
  async function toggle() {
    try {
      const result = await save(!on).unwrap();
      toast.success(
        result.enabled ? "Meta tracking turned on" : "Meta tracking turned off",
      );
    } catch (failure) {
      toast.error(userMessage(failure, "The switch could not be changed."));
    }
  }
  return (
    <section className="studio-panel mk-panel" aria-labelledby="mk-switch">
      <div className="mk-head">
        <span className="mk-icon" aria-hidden="true">
          <Megaphone size={18} />
        </span>
        <div>
          <h2 id="mk-switch">Meta tracking</h2>
          <p>
            One switch for the Pixel and the Conversions API. Changes take
            effect within about 30 seconds, without a deploy. EU/EEA, UK and
            Swiss visitors, visitors whose country is unknown and opted-out
            learners are never tracked.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Meta tracking"
          className="mk-switch"
          data-on={on || undefined}
          disabled={saving.isLoading || (!on && !ready)}
          onClick={toggle}
        >
          <span className="mk-switch-track" aria-hidden="true">
            <span />
          </span>
          {on ? "On" : "Off"}
        </button>
      </div>
      {!on && !ready && (
        <p className="mk-note">
          Finish the setup below before turning tracking on.
        </p>
      )}
      <SetupList setup={overview.setup} />
      <BrowserCheck browser={overview.yourBrowser} />
      {overview.setup.testEventCode && (
        <p className="mk-note" data-tone="warning">
          <AlertTriangle size={15} aria-hidden="true" />
          META_TEST_EVENT_CODE is set: server events go to Meta&apos;s Test
          Events tool, not to your ad reports. Remove it after testing.
        </p>
      )}
      <p className="mk-meta">
        Graph API {overview.setup.graphApiVersion}
        {overview.switch.updatedAt &&
          ` · Switch last changed ${date(overview.switch.updatedAt, true)}`}
      </p>
    </section>
  );
}

function Delivery({ overview, query }) {
  return (
    <section className="studio-panel mk-panel" aria-labelledby="mk-delivery">
      <div className="mk-head">
        <span className="mk-icon" aria-hidden="true">
          <Send size={18} />
        </span>
        <div>
          <h2 id="mk-delivery">Server events</h2>
          <p>
            Conversions API events from the last {overview.retentionDays} days.
            Meta removes duplicates of the same action sent by the Pixel.
          </p>
        </div>
        <RefreshButton query={query} label="Server events" />
      </div>
      <div className="mk-table-wrap">
        <table className="mk-table">
          <thead>
            <tr>
              <th scope="col">Event</th>
              <th scope="col">Sent</th>
              <th scope="col">Waiting</th>
              <th scope="col">Failed</th>
              <th scope="col">Not sent</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(EVENT_LABELS).map(([name, label]) => {
              const counts = overview.events[name] || {};
              return (
                <tr key={name}>
                  <th scope="row">{label}</th>
                  <td>{counts.sent || 0}</td>
                  <td>{(counts.pending || 0) + (counts.sending || 0)}</td>
                  <td data-alert={counts.failed > 0 || undefined}>
                    {counts.failed || 0}
                  </td>
                  <td>{counts.cancelled || 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mk-meta">
        &quot;Not sent&quot; means the learner opted out, tracking was switched
        off, or the account was deleted before sending.
      </p>
      {overview.recentFailures.length > 0 && (
        <ul className="mk-failures" aria-label="Recent failures">
          {overview.recentFailures.map((item, index) => (
            <li key={`${item.name}-${index}`}>
              <strong>{EVENT_LABELS[item.name] || item.name}</strong>
              <span>{reasonText(item.reason)}</span>
              <time dateTime={item.at}>{date(item.at, true)}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Source({ source }) {
  if (!source) return <span className="mk-muted">Not recorded</span>;
  const main = [source.source, source.medium].filter(Boolean).join(" / ");
  return (
    <span className="mk-source">
      <span>
        {main || (source.metaClick ? "Meta ad" : "Unknown")}
        {source.metaClick && main && (
          <span className="mk-badge">Meta ad click</span>
        )}
      </span>
      {source.campaign && (
        <span className="mk-muted">Campaign: {source.campaign}</span>
      )}
      {source.landingPath && (
        <span className="mk-muted">Landed on {source.landingPath}</span>
      )}
    </span>
  );
}

function LearnerToggle({ learner }) {
  const [save, saving] = useSetLearnerAdTrackingMutation();
  const on = !learner.adTrackingOptOut;
  async function toggle() {
    try {
      await save({ id: learner._id, optOut: on }).unwrap();
      toast.success(
        on
          ? `Ad measurement turned off for ${learner.name || "this learner"}`
          : `Ad measurement turned back on for ${learner.name || "this learner"}`,
      );
    } catch (failure) {
      toast.error(userMessage(failure, "The setting could not be changed."));
    }
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`Ad measurement for ${learner.name || learner.email}`}
      className="mk-switch mk-switch-small"
      data-on={on || undefined}
      disabled={saving.isLoading}
      onClick={toggle}
    >
      <span className="mk-switch-track" aria-hidden="true">
        <span />
      </span>
      {on ? "On" : "Opted out"}
    </button>
  );
}

const STATUS_LABELS = {
  registered: "Registered",
  checkout: "Checkout not finished",
  purchased: "Purchased",
  refunded: "Refunded",
};
const option = ([value, label]) => ({ value, label });
const FILTERS = [
  {
    name: "status",
    label: "Status",
    options: [["all", "Everyone"], ...Object.entries(STATUS_LABELS)].map(
      option,
    ),
  },
  {
    name: "source",
    label: "Source",
    options: [
      ["all", "Any"],
      ["meta", "Meta ads"],
      ["other", "Other links"],
      ["none", "Not recorded"],
    ].map(option),
  },
  {
    name: "emailed",
    label: "Emailed",
    options: [
      ["all", "Any"],
      ["yes", "Already emailed"],
      ["no", "Not emailed"],
    ].map(option),
  },
  {
    name: "sort",
    label: "Sort",
    options: [
      ["newest", "Newest first"],
      ["oldest", "Oldest first"],
    ].map(option),
  },
];
const NO_FILTERS = {
  status: "all",
  source: "all",
  emailed: "all",
  sort: "newest",
};

function LastEmail({ person, emails }) {
  // Buyers are never offered these emails, so there is nothing to explain.
  const bought = ["purchased", "refunded"].includes(person.status);
  return (
    <span className="mk-source">
      {person.lastEmail && (
        <span className="mk-muted">
          {person.lastEmail.label}, {date(person.lastEmail.at)}
        </span>
      )}
      {!bought &&
        emails?.on &&
        (person.emailBlocked ? (
          <span className="mk-muted">{emailReason(person.emailBlocked)}</span>
        ) : (
          <PersonEmail person={person} types={emails.types} />
        ))}
      {!person.lastEmail && (bought || !emails?.on) && (
        <span className="mk-muted">None</span>
      )}
    </span>
  );
}

// One row of filters. An unused filter shows its name and a used one shows the
// choice, so it is clear at a glance how the list is narrowed.
function LearnerFilters({ filters, onChange }) {
  const narrowed = Object.keys(filters).some(
    (name) => name !== "sort" && filters[name] !== NO_FILTERS[name],
  );
  return (
    <div className="mk-filters" role="group" aria-label="Filter and sort">
      {FILTERS.map(({ name, label, options }) => {
        const used = filters[name] !== NO_FILTERS[name];
        const chosen = options.find((item) => item.value === filters[name]);
        const sort = name === "sort";
        return (
          <CustomSelect
            key={name}
            label={label}
            aria-label={`${label}: ${chosen.label}`}
            className={sort ? "mk-sort" : undefined}
            triggerClassName={used ? "mk-used" : undefined}
            popupClassName="mk-filter-menu"
            triggerContent={
              <span className="mk-filter-name">
                {sort && <ArrowUpDown size={14} aria-hidden="true" />}
                <span>{sort || used ? chosen.label : label}</span>
              </span>
            }
            options={options}
            value={filters[name]}
            onChange={(value) => onChange({ ...filters, [name]: value })}
          />
        );
      })}
      {narrowed && (
        <button
          type="button"
          className="mk-clear"
          aria-label="Clear filters"
          onClick={() => onChange({ ...NO_FILTERS, sort: filters.sort })}
        >
          Clear
        </button>
      )}
    </div>
  );
}

const PAGE_SIZES = [20, 50, 100].map((size) => ({
  value: String(size),
  label: String(size),
}));

function LearnerPages({ data, pageSize, busy, onPage, onPageSize }) {
  // An older API reply has no size; use the one that was asked for.
  const size = data.pageSize || pageSize;
  const first = data.total ? (data.page - 1) * size + 1 : 0;
  const last = first ? first + data.learners.length - 1 : 0;
  const people = data.total === 1 ? "person" : "people";
  return (
    <div className="mk-pages">
      <p className="mk-range" aria-live="polite">
        Showing{" "}
        <strong>
          {first}-{last}
        </strong>{" "}
        of <strong>{data.total}</strong> {people}
      </p>
      <div className="mk-page-tools">
        <div className="mk-page-size">
          <span aria-hidden="true">Rows per page</span>
          <CustomSelect
            label="Rows per page"
            aria-label={`Rows per page: ${size}`}
            popupClassName="mk-filter-menu"
            menuAlign="right"
            triggerContent={<span className="mk-filter-name">{size}</span>}
            options={PAGE_SIZES}
            value={String(size)}
            onChange={(value) => onPageSize(Number(value))}
          />
        </div>
        {data.pages > 1 && (
          <nav className="mk-page-nav" aria-label="Registered user pages">
            <button
              type="button"
              className="mk-page-button"
              aria-label="Previous page"
              disabled={data.page <= 1 || busy}
              onClick={() => onPage(data.page - 1)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            {pageButtons(data.page, data.pages).map((item) =>
              typeof item === "number" ? (
                <button
                  key={item}
                  type="button"
                  className="mk-page-button"
                  aria-label={`Page ${item}`}
                  aria-current={item === data.page ? "page" : undefined}
                  disabled={busy && item !== data.page}
                  onClick={() => item !== data.page && onPage(item)}
                >
                  {item}
                </button>
              ) : (
                <span key={item} className="mk-page-gap" aria-hidden="true">
                  ...
                </span>
              ),
            )}
            <button
              type="button"
              className="mk-page-button"
              aria-label="Next page"
              disabled={data.page >= data.pages || busy}
              onClick={() => onPage(data.page + 1)}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}

function Learners() {
  const [params] = useSearchParams();
  // Other admin pages link here with a status, for example
  // /admin/marketing?status=checkout from Operations.
  const [linkedStatus] = useState(() =>
    STATUS_LABELS[params.get("status")] ? params.get("status") : null,
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(() =>
    linkedStatus ? { ...NO_FILTERS, status: linkedStatus } : NO_FILTERS,
  );
  const section = useRef(null);
  useEffect(() => {
    if (linkedStatus) section.current?.scrollIntoView?.({ block: "start" });
  }, [linkedStatus]);
  const query = useGetMarketingLearnersQuery({
    page,
    pageSize,
    search,
    ...filters,
  });
  const filtered =
    Boolean(search) ||
    Object.keys(filters).some(
      (name) => name !== "sort" && filters[name] !== NO_FILTERS[name],
    );
  // While another page loads, the table keeps showing the last one, dimmed.
  const data = query.currentData ?? (query.isFetching ? query.data : undefined);
  const stale = !query.currentData && Boolean(data);
  // Fewer people than before (for example after a refresh) can leave the
  // current page empty; go to the last page that has people.
  const lastPage = query.currentData?.pages;
  useEffect(() => {
    if (lastPage && page > lastPage) setPage(lastPage);
  }, [lastPage, page]);
  function goTo(next) {
    setPage(next);
    // The buttons are below the table, so bring its first row into view.
    const top = section.current?.getBoundingClientRect().top;
    if (top < 0) section.current.scrollIntoView({ block: "start" });
  }
  function submit(event) {
    event.preventDefault();
    setPage(1);
    setSearch(draft.trim().slice(0, 80));
  }
  return (
    <section
      ref={section}
      className="studio-panel mk-panel"
      aria-labelledby="mk-learners"
    >
      <div className="mk-head">
        <span className="mk-icon" aria-hidden="true">
          <Users size={18} />
        </span>
        <div>
          <h2 id="mk-learners">Registered users and where they came from</h2>
          <p>
            Everyone who created an account, whether or not they bought a
            course. Source is the ad or campaign link they arrived from, saved
            only when ad measurement was allowed.
          </p>
        </div>
        <RefreshButton query={query} label="Registered users" />
      </div>
      <div className="mk-toolbar">
        <form className="mk-search" role="search" onSubmit={submit}>
          <label htmlFor="mk-search-input" className="sr-only">
            Search registered users by name or email
          </label>
          <Search size={16} aria-hidden="true" />
          <input
            id="mk-search-input"
            type="search"
            value={draft}
            maxLength={80}
            placeholder="Name or email"
            onChange={(event) => setDraft(event.target.value)}
          />
          <button type="submit" className="cw-button">
            Search
          </button>
        </form>
        <LearnerFilters
          filters={filters}
          onChange={(next) => {
            setPage(1);
            setFilters(next);
          }}
        />
      </div>
      {data?.emails && !data.emails.on && (
        <p className="mk-muted">
          To send an email from this table, turn on All optional emails on the{" "}
          <Link to="/admin/emails">Emails page</Link>.
        </p>
      )}
      {query.error && <QueryError query={query} label="Registered users" />}
      {!data && !query.error && (
        <LoadingState label="Loading registered users" />
      )}
      {data && data.learners.length === 0 && (
        <p className="mk-muted mk-empty">
          {filtered
            ? "Nobody matches this search and these filters."
            : "Nobody has registered yet."}
        </p>
      )}
      {data && data.learners.length > 0 && (
        <>
          <TableScroll
            label="Registered users"
            className={`mk-learners-wrap${stale ? " mk-stale" : ""}`}
          >
            <table className="mk-learners" aria-busy={stale || undefined}>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Status</th>
                  <th scope="col">Joined</th>
                  <th scope="col">Source</th>
                  <th scope="col">Last email</th>
                  <th scope="col">Ad measurement</th>
                </tr>
              </thead>
              <tbody>
                {data.learners.map((learner) => (
                  <tr key={learner._id}>
                    <th scope="row">{learner.name || "No name"}</th>
                    <td>{learner.email}</td>
                    <td>
                      {STATUS_LABELS[learner.status] && (
                        <span
                          className="mk-status"
                          data-status={learner.status}
                        >
                          {STATUS_LABELS[learner.status]}
                        </span>
                      )}
                    </td>
                    <td>{date(learner.joinedAt)}</td>
                    <td>
                      <Source source={learner.source} />
                    </td>
                    <td>
                      <LastEmail person={learner} emails={data.emails} />
                    </td>
                    <td>
                      <LearnerToggle learner={learner} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          <LearnerPages
            data={data}
            pageSize={pageSize}
            busy={query.isFetching}
            onPage={goTo}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </>
      )}
    </section>
  );
}

export default function AdminMarketing() {
  // The region cookie comes from the website, so get it before asking the API.
  const [regionReady, setRegionReady] = useState(false);
  useEffect(() => {
    let live = true;
    ensureRegion().then(() => live && setRegionReady(true));
    return () => {
      live = false;
    };
  }, []);
  const overview = useGetMarketingOverviewQuery(undefined, {
    skip: !regionReady,
  });
  return (
    <WorkspacePage
      eyebrow="Administration"
      title="Marketing"
      description="Meta ad measurement for Facebook and Instagram, and where registered users came from."
    >
      {overview.error && <QueryError query={overview} label="Marketing" />}
      {!overview.currentData && !overview.error && (
        <LoadingState label="Loading marketing" />
      )}
      {overview.currentData && (
        <div className="mk-grid">
          <TrackingSwitch overview={overview.currentData} />
          <Delivery overview={overview.currentData} query={overview} />
        </div>
      )}
      <Learners />
    </WorkspacePage>
  );
}
