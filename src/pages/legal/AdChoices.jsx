import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import { CheckCircle2, MegaphoneOff, ShieldCheck } from "lucide-react";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import { userMessage } from "@/lib/user-messages.js";
import {
  useGetAdTrackingQuery,
  useSetAdTrackingPreferenceMutation,
} from "@/services/api/marketingApi.js";
import {
  ensureRegion,
  forgetAdSource,
  setPixel,
} from "@/features/marketing/ad-tracking.js";

const EMAIL = "contact@darslearn.com";

function currentState(data) {
  if (data.optedOut)
    return {
      on: false,
      title: "Ad measurement is off for you",
      text: "We do not share your activity with Meta for advertising.",
    };
  if (data.enabled)
    return {
      on: true,
      title: "Ad measurement is on",
      text: "We share limited activity with Meta to learn whether our ads work.",
    };
  if (data.reason === "consent_required")
    return {
      on: false,
      title: "Ad measurement does not run in your region",
      text: "Where the law requires your consent first, these tools stay off.",
    };
  if (data.reason === "region_unknown")
    return {
      on: false,
      title: "Ad measurement is off",
      text: "We could not confirm your region, so these tools stay off.",
    };
  return {
    on: false,
    title: "Ad measurement is currently off",
    text: "DarsLearn is not sending any activity to Meta at the moment.",
  };
}

export default function AdChoices() {
  const userId = useSelector((state) => state.user?.user?._id) || "guest";
  const [regionReady, setRegionReady] = useState(false);
  useEffect(() => {
    let current = true;
    ensureRegion().finally(() => current && setRegionReady(true));
    return () => {
      current = false;
    };
  }, []);
  const status = useGetAdTrackingQuery(userId, { skip: !regionReady });
  const [save, saving] = useSetAdTrackingPreferenceMutation();
  const data = status.currentData;

  async function choose(optOut) {
    try {
      const result = await save(optOut).unwrap();
      if (optOut) {
        setPixel(null);
        forgetAdSource();
      }
      toast.success(
        result.optedOut
          ? "Ad measurement turned off"
          : "Ad measurement turned back on",
      );
    } catch (failure) {
      toast.error(
        userMessage(failure, "Your choice could not be saved. Try again."),
      );
    }
  }

  const state = data ? currentState(data) : null;
  return (
    <main className="grid min-h-[65vh] place-items-center bg-[#fbfcfa] px-4 py-16 text-[#172b24] sm:px-6">
      <section
        className="w-full max-w-2xl rounded-2xl border border-[#dfe6e2] bg-white p-7 shadow-[0_20px_55px_rgba(21,54,44,.08)] sm:p-10"
        aria-labelledby="ad-choices-title"
      >
        <span className="grid size-14 place-items-center rounded-2xl bg-[#edf4f1] text-primary">
          <ShieldCheck className="size-6" aria-hidden="true" />
        </span>
        <p className="mt-6 text-xs font-black uppercase tracking-[0.15em] text-primary">
          Ad choices
        </p>
        <h1
          id="ad-choices-title"
          className="mt-2 text-balance font-display text-3xl font-black tracking-[-0.04em]"
        >
          Choose how we measure our ads
        </h1>
        <p className="mt-4 text-sm font-medium leading-7 text-[#687970]">
          We advertise DarsLearn on Facebook and Instagram. Where it is allowed,
          we use Meta&apos;s tools to learn whether our ads work. We never share
          your lessons, progress, notes, quiz results, certificates or card
          details.
        </p>

        <div className="mt-7 rounded-xl border border-[#e3ebe7] bg-[#f7faf8] p-5">
          {!data && !status.error && (
            <LoadingState variant="inline" label="Checking your choice" />
          )}
          {status.error && (
            <p role="alert" className="text-sm font-semibold text-[#9f2d20]">
              {userMessage(
                status.error,
                "Your current choice could not be loaded.",
              )}
            </p>
          )}
          {state && (
            <div role="status" className="flex items-start gap-3">
              {state.on ? (
                <CheckCircle2
                  className="mt-0.5 size-5 shrink-0 text-primary"
                  aria-hidden="true"
                />
              ) : (
                <MegaphoneOff
                  className="mt-0.5 size-5 shrink-0 text-[#687970]"
                  aria-hidden="true"
                />
              )}
              <div>
                <p className="font-black">{state.title}</p>
                <p className="mt-1 text-sm leading-6 text-[#687970]">
                  {state.text}
                </p>
              </div>
            </div>
          )}
          {data && (
            <div className="mt-5 flex flex-wrap gap-3">
              {data.optedOut ? (
                <AsyncButton
                  className="cw-button"
                  loading={saving.isLoading}
                  loadingLabel="Saving"
                  onClick={() => choose(false)}
                >
                  Turn ad measurement back on
                </AsyncButton>
              ) : (
                <AsyncButton
                  className="cw-button cw-primary"
                  loading={saving.isLoading}
                  loadingLabel="Saving"
                  onClick={() => choose(true)}
                >
                  Turn off ad measurement
                </AsyncButton>
              )}
            </div>
          )}
          {data && (
            <p className="mt-4 text-xs leading-5 text-[#687970]">
              {data.signedIn
                ? "Your choice is saved on your account and on this browser."
                : "Your choice is saved on this browser. Log in to save it on your account too."}
            </p>
          )}
        </div>

        <p className="mt-6 text-sm leading-7 text-[#687970]">
          You can also change your ad settings in your Facebook or Instagram
          account, or email <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. Read more
          in our <Link to="/privacy">privacy policy</Link>.
        </p>
      </section>
    </main>
  );
}
