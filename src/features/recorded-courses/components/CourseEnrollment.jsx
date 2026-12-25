import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import LoadingState from "@/components/feedback/LoadingState.jsx";
import paymentApi, {
  useCreateCourseCheckoutMutation,
  useVerifyCourseCheckoutMutation,
  useReconcileCoursePaymentMutation,
  useGetCourseAccessQuery,
  useGetCoursePaymentStatusQuery,
} from "@/services/api/user/paymentApi.js";
import { useEnrollFreeCourseMutation } from "@/services/api/user/learnerApi.js";
import {
  checkoutAttempt,
  clearCheckout,
  hostedCheckoutUrl,
  readCheckout,
  saveCheckout,
} from "@/features/payments/checkout-session.js";
import { userMessage } from "@/lib/user-messages.js";
import { enrollLabel, formatPrice } from "@/lib/format-price.js";
import { buyReturnState } from "@/features/auth/checkout-return.js";
import { enrollmentFailureMessage } from "@/features/payments/enrollment-feedback.js";
import { openRazorpayCheckout } from "@/features/payments/razorpay-checkout.js";
import { onCourseBuyRequest } from "@/features/recorded-courses/model/course-buy-request.js";
import {
  orderValue,
  pixelEventId,
  trackPixelEvent,
  trackPurchaseOnce,
} from "@/features/marketing/ad-tracking.js";

// How long a buy-bar tap waits for the card to finish checking access.
const HELD_TAP_MS = 5000;
const awaitingConfirmation =
  "We could not confirm your payment yet. Check payment status again shortly; do not make another payment.";

export default function CourseEnrollment({ course }) {
  const user = useSelector((state) => state.user.user);
  const location = useLocation();
  if (!user?._id && course.enrollmentOpen === false)
    return (
      <p className="cd-enrollment-feedback" role="status">
        Enrollment is currently closed. Existing learners can continue from My
        learning.
      </p>
    );
  if (!user?._id) {
    // Buying starts with a quick sign-up; afterwards the learner comes back here
    // and checkout opens by itself (see checkout-return.js).
    const returnState = buyReturnState(
      `/courses/${encodeURIComponent(course.slug)}${location.search}`,
      course.title,
    );
    const free = course.price.current === 0;
    return (
      <>
        <Link
          className="cw-button cw-primary cd-enrollment-action"
          to="/register"
          state={returnState}
        >
          {enrollLabel(course.price)}
          <ArrowRight size={16} />
        </Link>
        <p className="cd-enrollment-note">
          {free
            ? "Create your free account and start learning."
            : "Create your free account, complete your payment and start learning."}{" "}
          Already have an account?{" "}
          <Link to="/login" state={returnState}>
            Log in
          </Link>
        </p>
      </>
    );
  }
  return (
    <EnrollmentAction
      key={`${user._id}/${course.id}`}
      course={course}
      user={user}
    />
  );
}

function EnrollmentAction({ course, user }) {
  const dispatch = useDispatch();
  const access = useGetCourseAccessQuery(course.id, {
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  });
  const [enroll, enrolling] = useEnrollFreeCourseMutation();
  const [checkout, paying] = useCreateCourseCheckoutMutation();
  const [verify, verifying] = useVerifyCourseCheckoutMutation();
  const [reconcile, reconciling] = useReconcileCoursePaymentMutation();
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutDelayed, setCheckoutDelayed] = useState(false);
  const checkoutController = useRef(null);
  const [intentId, setIntentId] = useState(
    () => readCheckout(user._id, course.id)?.intentId || null,
  );
  const restoredIntent = useRef(intentId);
  const awaitingAccess = useRef(false);
  const [latest, setLatest] = useState(null);
  const [error, setError] = useState("");
  const [polling, setPolling] = useState(true);
  const [pollRevision, setPollRevision] = useState(0);
  const lock = useRef(false),
    mounted = useRef(true);
  const location = useLocation(),
    navigate = useNavigate();
  const startCheckout = useRef(location.state?.startCheckout === true);
  const arrivedAt = useRef(Date.now());
  const joinRef = useRef(null);
  const status = useGetCoursePaymentStatusQuery(intentId, {
    skip: !intentId,
    pollingInterval: polling ? 5000 : 0,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const payment = status.currentData || latest;
  const free = course.price.current === 0;
  const active = access.currentData?.canAccessCourse === true && !access.error;
  const busy =
    enrolling.isLoading ||
    paying.isLoading ||
    verifying.isLoading ||
    reconciling.isLoading ||
    checkoutOpen;
  const enrollmentOpen =
    access.currentData?.enrollmentOpen ?? course.enrollmentOpen;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      checkoutController.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!checkoutOpen) return;
    const timer = setTimeout(() => setCheckoutDelayed(true), 15000);
    return () => clearTimeout(timer);
  }, [checkoutOpen]);
  const rememberPayment = useCallback(
    async (confirmed) => {
      if (!mounted.current) return;
      setLatest(confirmed);
      await dispatch(
        paymentApi.util.upsertQueryData(
          "getCoursePaymentStatus",
          confirmed.intentId,
          confirmed,
        ),
      );
    },
    [dispatch],
  );
  const recoverPayment = useCallback(
    async (id) => {
      const confirmed = await reconcile({ intentId: id }).unwrap();
      await rememberPayment(confirmed);
    },
    [reconcile, rememberPayment],
  );
  useEffect(() => {
    if (
      !intentId ||
      restoredIntent.current !== intentId ||
      payment?.state !== "pending"
    )
      return;
    restoredIntent.current = null;
    awaitingAccess.current = true;
    recoverPayment(intentId).catch(() => {
      if (mounted.current) setError(awaitingConfirmation);
    });
  }, [intentId, payment?.state, recoverPayment]);
  useEffect(() => {
    if (!active || !awaitingAccess.current) return;
    awaitingAccess.current = false;
    toast.success("Your course is ready", {
      id: `course-access:${user._id}:${course.id}`,
      description:
        "You can start learning now or find this course in My learning.",
    });
  }, [active, user._id, course.id]);
  useEffect(() => {
    if (status.error?.status === 410) {
      clearCheckout(user._id, course.id);
      setIntentId(null);
      setLatest(null);
      setPolling(false);
    }
  }, [status.error, user._id, course.id]);
  useEffect(() => {
    if (!intentId || (payment?.state && payment.state !== "pending")) {
      setPolling(false);
      return;
    }
    setPolling(true);
    const timer = setTimeout(() => setPolling(false), 120000);
    return () => clearTimeout(timer);
  }, [intentId, payment?.state, pollRevision]);
  // The amount comes from the server's order, and the API sends the matching
  // Purchase event only after the gateway confirms payment.
  useEffect(() => {
    if (payment?.state === "paid" && payment.intentId)
      trackPurchaseOnce(payment.intentId, orderValue(payment));
  }, [payment]);
  useEffect(() => {
    if (payment?.state && payment.state !== "pending") {
      dispatch(
        paymentApi.util.invalidateTags([
          { type: "CourseAccess", id: course.id },
          "LearningLibrary",
        ]),
      );
    }
  }, [payment?.state, course.id, dispatch]);

  async function join() {
    if (lock.current || active) return;
    lock.current = true;
    setError("");
    try {
      if (free && !intentId) {
        await enroll({ courseId: course.id }).unwrap();
      } else {
        awaitingAccess.current = true;
        let attempt = checkoutAttempt(user._id, course.id, payment);
        if (!attempt.intentId) {
          setLatest(null);
          setIntentId(null);
        }
        let result = await checkout({
          courseId: course.id,
          idempotencyKey: attempt.idempotencyKey,
        }).unwrap();
        if (!mounted.current) return;
        if (result.replaced && result.state === "failed") {
          // The saved checkout expired or its price changed, and the server closed it
          // unpaid. Start once more with a new key to get today's price.
          if (
            readCheckout(user._id, course.id)?.idempotencyKey ===
            attempt.idempotencyKey
          )
            clearCheckout(user._id, course.id);
          attempt = checkoutAttempt(user._id, course.id, null);
          setLatest(null);
          setIntentId(null);
          result = await checkout({
            courseId: course.id,
            idempotencyKey: attempt.idempotencyKey,
          }).unwrap();
          if (!mounted.current) return;
        }
        saveCheckout(user._id, course.id, {
          ...attempt,
          intentId: result.intentId,
        });
        setLatest(result);
        setIntentId(result.intentId);
        if (result.state === "pending") {
          // Same event ID as the server's event for this order (sent once per order).
          trackPixelEvent(
            "InitiateCheckout",
            pixelEventId.checkout(result.intentId),
            orderValue(result),
          );
          if (result.checkout?.provider === "razorpay") {
            setCheckoutDelayed(false);
            setCheckoutOpen(true);
            checkoutController.current = new AbortController();
            const response = await openRazorpayCheckout({
              payment: result,
              course,
              user,
              signal: checkoutController.current.signal,
            });
            checkoutController.current = null;
            if (!mounted.current) return;
            setCheckoutOpen(false);
            if (response) {
              try {
                const confirmed = await verify({
                  intentId: result.intentId,
                  ...response,
                }).unwrap();
                if (!mounted.current) return;
                await rememberPayment(confirmed);
              } catch {
                try {
                  await recoverPayment(result.intentId);
                } catch {
                  if (mounted.current) setError(awaitingConfirmation);
                }
              }
            } else {
              try {
                await recoverPayment(result.intentId);
              } catch {
                if (mounted.current) setError(awaitingConfirmation);
              }
            }
            setPollRevision((revision) => revision + 1);
          } else {
            const destination = hostedCheckoutUrl(result.checkout);
            if (destination) window.location.assign(destination);
            else
              setError(
                "Online payment is not available for this checkout yet. Please contact our team; your course access has not changed.",
              );
          }
        }
      }
      if (mounted.current) await access.refetch();
    } catch (failure) {
      if (mounted.current) {
        if (failure?.status === 410) {
          clearCheckout(user._id, course.id);
          setIntentId(null);
          setLatest(null);
          setPolling(false);
        }
        setError(enrollmentFailureMessage(failure));
      }
    } finally {
      checkoutController.current = null;
      lock.current = false;
      if (mounted.current) setCheckoutOpen(false);
    }
  }

  // Signed in from the Buy button: open checkout once, exactly as if Buy was pressed,
  // but only after fresh access data confirms this learner can and should buy.
  useEffect(() => {
    joinRef.current = join;
  });
  useEffect(() => {
    if (!startCheckout.current || access.isFetching) return;
    // Wait for an answer fetched after arriving here, never an older cached one.
    const fresh =
      access.isSuccess && access.fulfilledTimeStamp >= arrivedAt.current;
    if (!fresh && !access.isError) return;
    startCheckout.current = false;
    // Drop the marker so a refresh or Back never opens checkout again.
    navigate(`${location.pathname}${location.search}${location.hash}`, {
      replace: true,
      state: null,
    });
    const owner =
      user.role === "instructor" &&
      String(course.instructor.id) === String(user._id);
    const data = access.currentData;
    if (
      access.isError ||
      !data ||
      data.canAccessCourse === true ||
      owner ||
      enrollmentOpen === false ||
      intentId ||
      (!free && data.checkoutAvailable !== true)
    )
      return;
    joinRef.current();
  }, [
    access.isFetching,
    access.isSuccess,
    access.isError,
    access.fulfilledTimeStamp,
    access.currentData,
    navigate,
    location.pathname,
    location.search,
    location.hash,
    user.role,
    user._id,
    course.instructor.id,
    enrollmentOpen,
    intentId,
    free,
  ]);

  // The buy bar at the bottom of a phone screen does exactly what this card's
  // main button does (Buy course, Enroll for free or Continue payment), so one
  // tap is enough. Continuing reuses the same order or the server replaces an
  // expired one, so it can never charge twice. When the card shows no usable
  // button (still loading, a payment being confirmed or reviewed, a message
  // to read) the page just scrolls here. A tap while the card is re-checking
  // access (for example after switching back from another app) is kept for a
  // few seconds and used once the check finishes.
  const quickBuy = useRef(null);
  const heldTap = useRef(0);
  useEffect(() => {
    const checking = access.isFetching || Boolean(intentId && status.isLoading);
    const canBuy = () => {
      const data = access.currentData;
      const owner =
        user.role === "instructor" &&
        String(course.instructor.id) === String(user._id);
      return !(
        !data ||
        checking ||
        access.error ||
        active ||
        busy ||
        owner ||
        enrollmentOpen === false ||
        (!free && data.checkoutAvailable !== true) ||
        (intentId && status.error) ||
        ["paid", "review_required"].includes(payment?.state)
      );
    };
    quickBuy.current = () => {
      if (checking) heldTap.current = Date.now();
      else if (canBuy()) join();
    };
    if (heldTap.current && !checking) {
      const recent = Date.now() - heldTap.current < HELD_TAP_MS;
      heldTap.current = 0;
      if (recent && canBuy()) join();
    }
  });
  useEffect(
    () => onCourseBuyRequest(course.id, () => quickBuy.current?.()),
    [course.id],
  );

  if (active)
    return (
      <>
        <p className="cd-enrollment-status" role="status">
          <CheckCircle2 size={17} />
          You have access to this course
        </p>
        <Link
          className="cw-button cw-primary cd-enrollment-action"
          to={`/learn/${encodeURIComponent(course.slug)}`}
        >
          Continue learning
          <ArrowRight size={16} />
        </Link>
        <Link className="cd-preview-link" to="/dashboard/learning">
          My learning
        </Link>
      </>
    );
  if (access.isLoading || (!access.currentData && access.isFetching))
    return <LoadingState variant="inline" label="Checking course access" />;
  if (access.error)
    return (
      <div className="cd-enrollment-feedback" role="alert">
        <p>{userMessage(access.error)}</p>
        <AsyncButton
          className="cw-button"
          loading={access.isFetching}
          loadingLabel="Checking access"
          onClick={access.refetch}
        >
          Check access again
        </AsyncButton>
      </div>
    );
  if (
    user.role === "instructor" &&
    String(course.instructor.id) === String(user._id)
  )
    return (
      <Link
        className="cw-button cw-primary cd-enrollment-action"
        to={`/instructor/courses/${course.id}`}
      >
        Open course studio
        <ArrowRight size={16} />
      </Link>
    );
  if (
    enrollmentOpen === false &&
    (!intentId || ["failed", "refunded", "disputed"].includes(payment?.state))
  )
    return (
      <p className="cd-enrollment-feedback" role="status">
        Enrollment is currently closed. Existing learners can continue from My
        learning.
      </p>
    );
  if (!free && !intentId && access.currentData?.checkoutAvailable !== true)
    return (
      <p className="cd-enrollment-feedback" role="status">
        Online purchases are not available yet.{" "}
        <Link to="/contact">Contact our team</Link> for help with this course.
      </p>
    );
  return (
    <div>
      {payment?.state === "paid" ? (
        <>
          <p className="cd-enrollment-status" role="status">
            Payment confirmed. Checking your course access.
          </p>
          <AsyncButton
            className="cw-button"
            loading={access.isFetching}
            loadingLabel="Checking access"
            onClick={access.refetch}
          >
            Check course access
          </AsyncButton>
        </>
      ) : payment?.state === "review_required" ? (
        <p className="cd-enrollment-feedback" role="status">
          Your payment needs review. Please{" "}
          <Link to="/contact">contact our team</Link> before paying again.
        </p>
      ) : (
        <>
          {payment?.state === "pending" && (
            <div className="cd-checkout-summary">
              <div>
                <ShieldCheck size={19} aria-hidden="true" />
                <strong>Secure checkout</strong>
              </div>
              <p>{course.title}</p>
              <dl>
                <dt>Order total</dt>
                <dd>
                  {formatPrice(
                    payment.amountMinor /
                      10 ** ({ JPY: 0, KWD: 3 }[payment.currency] ?? 2),
                    payment.currency,
                  )}
                </dd>
              </dl>
              {payment.testMode && (
                <p>Test mode. No real money will be charged.</p>
              )}
              <p role="status">
                {verifying.isLoading
                  ? "Confirming your payment…"
                  : checkoutOpen
                    ? "Please wait for the secure payment window to open."
                    : "If you have already paid, check payment status before continuing."}
              </p>
            </div>
          )}
          {["failed", "refunded", "disputed"].includes(payment?.state) && (
            <p className="cd-enrollment-note" role="status">
              {payment.state === "failed"
                ? "The payment was not completed."
                : "This payment no longer provides course access."}
            </p>
          )}
          <AsyncButton
            className="cw-button cw-primary cd-enrollment-action"
            loading={busy}
            loadingLabel={
              verifying.isLoading || reconciling.isLoading
                ? "Confirming payment"
                : checkoutOpen
                  ? "Opening checkout…"
                  : free && !intentId
                    ? "Enrolling"
                    : "Preparing checkout"
            }
            disabled={
              Boolean(intentId && status.isLoading) || access.isFetching
            }
            onClick={join}
          >
            {payment?.state === "pending"
              ? "Continue payment"
              : free && !intentId
                ? "Enroll for free"
                : enrollLabel(course.price)}
            <ArrowRight size={16} />
          </AsyncButton>
          {checkoutOpen && checkoutDelayed && (
            <div className="cd-enrollment-feedback" role="status">
              <p>
                Checkout not visible? Close it and check payment status before
                trying again.
              </p>
              <button
                type="button"
                className="cw-button cd-payment-check"
                onClick={() => checkoutController.current?.abort()}
              >
                Close checkout and check status
              </button>
            </div>
          )}
          <p className="cd-enrollment-note">
            {free && !intentId
              ? "Join now and learn at your own pace."
              : "Course access starts after payment is confirmed."}
          </p>
        </>
      )}
      {intentId && !active && (
        <AsyncButton
          className="cw-button cd-payment-check"
          loading={status.isFetching || reconciling.isLoading}
          disabled={paying.isLoading || verifying.isLoading || checkoutOpen}
          loadingLabel="Checking payment"
          onClick={() => {
            setError("");
            if (payment?.state === "pending")
              recoverPayment(intentId).catch(() => {
                if (mounted.current) setError(awaitingConfirmation);
              });
            else status.refetch();
          }}
        >
          Check payment status
        </AsyncButton>
      )}
      {(error || status.error) && (
        <p className="cd-enrollment-feedback" role="alert">
          {error ||
            "We could not check your payment. Try again; do not start a second payment."}
        </p>
      )}
      {intentId && (
        <p className="cd-checkout-reference">Payment reference: {intentId}</p>
      )}
    </div>
  );
}
