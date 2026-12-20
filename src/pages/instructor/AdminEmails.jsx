import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  History,
  Mail,
  MailCheck,
} from "lucide-react";
import { WorkspacePage } from "@/components/lms/WorkspaceUI.jsx";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import { userMessage } from "@/lib/user-messages.js";
import { emailReason } from "@/features/emails/email-reasons.js";
import {
  useGetEmailOverviewQuery,
  useSendTestEmailMutation,
  useSetEmailSwitchMutation,
} from "@/services/api/emailsApi.js";
import "./admin-marketing.css";

const date = (value) =>
  value
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "";

function Switch({ type, label, on, disabled }) {
  const [save, saving] = useSetEmailSwitchMutation();
  async function toggle() {
    try {
      const result = await save({ type, enabled: !on }).unwrap();
      toast.success(`${label} turned ${result.enabled ? "on" : "off"}`);
    } catch (failure) {
      toast.error(userMessage(failure, "The switch could not be changed."));
    }
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className="mk-switch"
      data-on={on || undefined}
      disabled={saving.isLoading || disabled}
      onClick={toggle}
    >
      <span className="mk-switch-track" aria-hidden="true">
        <span />
      </span>
      {on ? "On" : "Off"}
    </button>
  );
}

function Setup({ setup }) {
  const items = [
    {
      ok: setup.sending,
      text: "Email provider is set",
      help: "The email provider is not set up on the API.",
    },
    {
      ok: setup.database,
      text: "Database indexes are ready",
      help: "Run npm run migrate:indexes on this database before turning emails on.",
    },
    {
      ok: setup.oneClickUnsubscribe,
      text: "Unsubscribe button in Gmail and other mail apps is ready",
      help: "Set API_PUBLIC_URL on the API to show an Unsubscribe button in Gmail. The link inside the email works without it.",
    },
  ];
  return (
    <ul className="mk-setup">
      {items.map((item) => (
        <li key={item.text} data-ok={item.ok || undefined}>
          {item.ok ? (
            <CheckCircle2 size={16} aria-hidden="true" />
          ) : (
            <AlertTriangle size={16} aria-hidden="true" />
          )}
          <span>{item.ok ? item.text : item.help}</span>
        </li>
      ))}
    </ul>
  );
}

function MasterSwitch({ overview }) {
  const { setup, limit } = overview;
  const on = overview.switch.enabled;
  const ready = setup.sending && setup.database;
  return (
    <section className="studio-panel mk-panel" aria-labelledby="em-master">
      <div className="mk-head">
        <span className="mk-icon" aria-hidden="true">
          <Mail size={18} />
        </span>
        <div>
          <h2 id="em-master">All optional emails</h2>
          <p>
            The master switch. Off stops every email on this page. Account
            verification, password reset and purchase emails are always sent.
          </p>
        </div>
        <Switch
          type="email"
          label="All optional emails"
          on={on}
          disabled={!on && !ready}
        />
      </div>
      <Setup setup={setup} />
      {setup.testMode && (
        <p className="mk-note" data-tone="warning">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>
            Test mode: this is not the live site, so emails go only to the{" "}
            {setup.testRecipients}{" "}
            {setup.testRecipients === 1 ? "address" : "addresses"} in
            EMAIL_TEST_RECIPIENTS.
          </span>
        </p>
      )}
      <p className="mk-meta">
        {limit.sentToday} of {limit.perDay} sent in the last 24 hours. Emails
        over the limit wait up to a day, then are skipped.
        {overview.switch.updatedAt &&
          ` Switch last changed ${date(overview.switch.updatedAt)}.`}
      </p>
    </section>
  );
}

function EmailType({ item, masterOn, setup }) {
  const [send, test] = useSendTestEmailMutation();
  const { counts, results } = item;
  const notListed = setup.testAddressAllowed === false;
  async function sendTest() {
    try {
      await send(item.type).unwrap();
      toast.success("Test email sent to your own address");
    } catch (failure) {
      toast.error(userMessage(failure, "The test email could not be sent."));
    }
  }
  const figures = [
    ["Sent", counts.sent],
    ...(results ? [[results.label, results.count]] : []),
    ["Waiting", counts.pending + counts.sending],
    ["Failed", counts.failed],
    ["Not needed", counts.cancelled],
  ];
  return (
    <section
      className="studio-panel mk-panel"
      aria-labelledby={`em-${item.type}`}
    >
      <div className="mk-head">
        <span className="mk-icon" aria-hidden="true">
          <MailCheck size={18} />
        </span>
        <div>
          <h2 id={`em-${item.type}`}>{item.label}</h2>
          <p>{item.description}</p>
        </div>
        <Switch type={item.type} label={item.label} on={item.enabled} />
      </div>
      {item.enabled && !masterOn && (
        <p className="mk-note">
          This is on, but nothing is sent while the master switch is off.
        </p>
      )}
      <div className="mk-table-wrap">
        <table className="mk-table">
          <thead>
            <tr>
              {figures.map(([label]) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {figures.map(([label, count]) => (
                <td
                  key={label}
                  data-alert={(label === "Failed" && count > 0) || undefined}
                >
                  {count}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div>
        <AsyncButton
          className="cw-button"
          loading={test.isLoading}
          loadingLabel="Sending"
          disabled={!setup.sending || notListed}
          onClick={sendTest}
        >
          Send me a test
        </AsyncButton>
        {notListed && (
          <p className="mk-muted">
            This button writes to your admin account, and its address is not in
            EMAIL_TEST_RECIPIENTS. Add it and restart the API to use the button.
            Real reminders do not need it.
          </p>
        )}
      </div>
    </section>
  );
}

function Recent({ items, retentionDays }) {
  return (
    <section className="studio-panel mk-panel" aria-labelledby="em-recent">
      <div className="mk-head">
        <span className="mk-icon" aria-hidden="true">
          <History size={18} />
        </span>
        <div>
          <h2 id="em-recent">Recently not sent</h2>
          <p>
            Why the latest emails were not sent. Records are deleted after{" "}
            {retentionDays} days.
          </p>
        </div>
      </div>
      {items.length ? (
        <ul className="mk-failures">
          {items.map((item, index) => (
            <li key={`${item.at}-${index}`}>
              <strong>{item.label}</strong>
              <span>{emailReason(item.reason)}</span>
              <time dateTime={item.at}>{date(item.at)}</time>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mk-muted">Nothing here yet.</p>
      )}
    </section>
  );
}

export default function AdminEmails() {
  const query = useGetEmailOverviewQuery();
  const overview = query.currentData;
  return (
    <WorkspacePage
      eyebrow="Administration"
      title="Emails"
      description="Reminders and other optional emails, and how they perform."
    >
      {query.error && (
        <div className="mk-error" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          <span>{userMessage(query.error, "Emails could not be loaded.")}</span>
          <AsyncButton
            className="cw-button"
            loading={query.isFetching}
            loadingLabel="Retrying"
            onClick={query.refetch}
          >
            Try again
          </AsyncButton>
        </div>
      )}
      {!overview && !query.error && <LoadingState label="Loading emails" />}
      {overview && (
        <>
          <div className="mk-grid">
            <MasterSwitch overview={overview} />
            {overview.types.map((item) => (
              <EmailType
                key={item.type}
                item={item}
                masterOn={overview.switch.enabled}
                setup={overview.setup}
              />
            ))}
          </div>
          <Recent
            items={overview.recent}
            retentionDays={overview.retentionDays}
          />
        </>
      )}
    </WorkspacePage>
  );
}
