import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { BellOff, Mail, MailCheck } from "lucide-react";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import { userMessage } from "@/lib/user-messages.js";
import {
  useGetEmailPreferenceQuery,
  useSetEmailPreferenceMutation,
} from "@/services/api/emailsApi.js";

const EMAIL = "contact@darslearn.com";
const INVALID =
  "This unsubscribe link is not valid. Open the link from your email again, or contact us.";

// Opened from the link in an email. Nothing changes until a button is pressed,
// because mail apps often open links by themselves to check them.
export default function EmailPreferences() {
  const { hash } = useLocation();
  const token = new URLSearchParams(hash.slice(1)).get("token") || "";
  const query = useGetEmailPreferenceQuery(token, { skip: !token });
  const [save, saving] = useSetEmailPreferenceMutation();
  const [saved, setSaved] = useState(null);
  const [failure, setFailure] = useState("");
  const data = saved || query.currentData;
  const problem =
    failure ||
    (!token
      ? INVALID
      : query.error &&
        !data &&
        (query.error.status === 404
          ? INVALID
          : userMessage(query.error, "Your choice could not be loaded.")));

  async function choose(subscribed) {
    setFailure("");
    try {
      setSaved(await save({ token, subscribed }).unwrap());
    } catch (error) {
      setFailure(
        userMessage(error, "Your choice could not be saved. Try again."),
      );
    }
  }

  return (
    <main className="grid min-h-[65vh] place-items-center bg-[#fbfcfa] px-4 py-16 text-[#172b24] sm:px-6">
      <section
        className="w-full max-w-2xl rounded-2xl border border-[#dfe6e2] bg-white p-7 shadow-[0_20px_55px_rgba(21,54,44,.08)] sm:p-10"
        aria-labelledby="email-preferences-title"
      >
        <span className="grid size-14 place-items-center rounded-2xl bg-[#edf4f1] text-primary">
          <Mail className="size-6" aria-hidden="true" />
        </span>
        <p className="mt-6 text-xs font-black uppercase tracking-[0.15em] text-primary">
          Email preferences
        </p>
        <h1
          id="email-preferences-title"
          className="mt-2 text-balance font-display text-3xl font-black tracking-[-0.04em]"
        >
          Choose which emails you get
        </h1>
        <div className="mt-7 rounded-xl border border-[#e3ebe7] bg-[#f7faf8] p-5">
          {token && !data && !problem && (
            <LoadingState variant="inline" label="Checking your choice" />
          )}
          {data && (
            <div role="status" className="flex items-start gap-3">
              {data.subscribed ? (
                <MailCheck
                  className="mt-0.5 size-5 shrink-0 text-primary"
                  aria-hidden="true"
                />
              ) : (
                <BellOff
                  className="mt-0.5 size-5 shrink-0 text-[#687970]"
                  aria-hidden="true"
                />
              )}
              <div>
                <p className="font-black">
                  {data.subscribed
                    ? `You receive ${data.label}`
                    : `You are unsubscribed from ${data.label}`}
                </p>
                <p className="mt-1 text-sm leading-6 text-[#687970]">
                  {data.subscribed
                    ? "You can stop them at any time."
                    : "You will still get essential emails, such as purchase confirmations and password resets."}
                </p>
              </div>
            </div>
          )}
          {problem && (
            <p
              role="alert"
              className={`text-sm font-semibold text-[#9f2d20] ${data ? "mt-4" : ""}`}
            >
              {problem}
            </p>
          )}
          {data && (
            <div className="mt-5">
              <AsyncButton
                className={`cw-button ${data.subscribed ? "cw-primary" : ""}`}
                loading={saving.isLoading}
                loadingLabel="Saving"
                onClick={() => choose(!data.subscribed)}
              >
                {data.subscribed
                  ? `Unsubscribe from ${data.label}`
                  : `Receive ${data.label} again`}
              </AsyncButton>
            </div>
          )}
        </div>
        <p className="mt-6 text-sm leading-7 text-[#687970]">
          Need help? Email <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. Read more in
          our <Link to="/privacy">privacy policy</Link>.
        </p>
      </section>
    </main>
  );
}
