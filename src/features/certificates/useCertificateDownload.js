import { useCallback, useEffect, useRef, useState } from "react";
import learnerApi from "@/services/api/user/learnerApi.js";
import { userFacingError, userMessage } from "@/lib/user-messages.js";

const GIVE_UP_MS = 120_000;
function startDownload(url) {
  if (!/^https:\/\//.test(url || ""))
    throw userFacingError(
      "We could not prepare your certificate. Please try again.",
    );
  // The link answers with an attachment, so the page stays where it is.
  const link = document.createElement("a");
  link.href = url;
  link.rel = "noopener";
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
}

// The first download prepares the PDF, which can take a few turns: the API says how
// long to wait. Leaving the page, or opening another certificate, stops waiting.
export default function useCertificateDownload(code) {
  const [request] = learnerApi.endpoints.downloadCertificate.useMutation();
  const [state, setState] = useState({ status: "idle", error: "" });
  const run = useRef(0),
    timer = useRef(null);
  const stop = useCallback(() => {
    run.current++;
    clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    setState({ status: "idle", error: "" });
    return stop;
  }, [code, stop]);

  const download = useCallback(async () => {
    stop();
    const id = run.current,
      deadline = Date.now() + GIVE_UP_MS;
    setState({ status: "starting", error: "" });
    try {
      for (;;) {
        const result = await request(code).unwrap();
        if (id !== run.current) return;
        if (result.state === "ready") {
          startDownload(result.url);
          setState({ status: "idle", error: "" });
          return;
        }
        const wait =
          Math.min(60, Math.max(1, Number(result.retryAfterSeconds) || 3)) *
          1000;
        if (Date.now() + wait > deadline)
          throw userFacingError(
            "Your certificate is taking longer than expected. Please try again in a few minutes.",
          );
        setState({ status: "preparing", error: "" });
        await new Promise((resolve) => {
          timer.current = setTimeout(resolve, wait);
        });
        if (id !== run.current) return;
      }
    } catch (error) {
      if (id === run.current)
        setState({
          status: "idle",
          error: userMessage(
            error,
            "We could not prepare your certificate. Please try again.",
          ),
        });
    }
  }, [code, request, stop]);

  return {
    download,
    busy: state.status !== "idle",
    preparing: state.status === "preparing",
    error: state.error,
  };
}
