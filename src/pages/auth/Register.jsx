import { useRef, useState } from "react";
import {
  firstInvalidField,
  registerFieldErrors,
} from "@/features/auth/auth-form-validation.js";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { AlertCircle } from "lucide-react";
import { toast } from "sonner";
import userAuthApi, {
  useRegisterMutation,
} from "@/services/api/user/userAuthApis.js";
import { setUser } from "@/store/slices/userSlice.js";
import { loginDestination } from "@/components/guards/loginDestination.js";
import {
  afterSignInState,
  authLinkState,
  buyingCourseTitle,
  isSessionUser,
} from "@/features/auth/checkout-return.js";
import { userMessage } from "@/lib/user-messages.js";
import AuthPage from "@/features/auth/components/AuthPage.jsx";
import AuthInput from "@/features/auth/components/AuthInput.jsx";
import GoogleSignIn from "@/features/auth/components/GoogleSignIn.jsx";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import {
  forgetAdSource,
  pixelEventId,
  readAdSource,
  trackPixelEvent,
} from "@/features/marketing/ad-tracking.js";

export default function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  // Typing in a field clears its own error.
  const edit = (key, setValue) => (event) => {
    setValue(event.target.value);
    setFieldErrors((previous) =>
      previous[key] ? { ...previous, [key]: "" } : previous,
    );
  };
  const [isLoading, setIsLoading] = useState(false);
  const pending = useRef(false);
  const [register] = useRegisterMutation();
  const dispatch = useDispatch(),
    navigate = useNavigate(),
    location = useLocation();
  const returnTo =
    typeof location.state?.from === "string" ? location.state.from : undefined;
  const buying = buyingCourseTitle(location.state);

  async function submit(event) {
    event.preventDefault();
    if (pending.current || isLoading) return;
    // The same rules as before, shown under each field instead of the browser's bubble.
    const problems = registerFieldErrors({ name, email, password });
    const first = firstInvalidField(problems, ["name", "email", "password"]);
    setFieldErrors(problems);
    if (first) {
      setError("");
      document.getElementById(`register-${first}`)?.focus();
      return;
    }
    pending.current = true;
    setIsLoading(true);
    setError("");
    try {
      const attribution = readAdSource();
      const result = await register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        ...(attribution && { attribution }),
      }).unwrap();
      // Same event ID as the server's Conversions API event, so Meta counts one.
      if (result?.user?._id) {
        trackPixelEvent(
          "CompleteRegistration",
          pixelEventId.registration(result.user._id),
        );
        forgetAdSource();
      }
      const session = result?.session;
      if (isSessionUser(session)) {
        // Signed in by the API: continue straight to where the learner was going.
        await dispatch(
          userAuthApi.util.upsertQueryData("me", undefined, session),
        );
        dispatch(setUser(session));
        toast.success("Your account has been created", {
          description:
            result.verificationEmailSent === true
              ? "We've sent a verification link to your email."
              : undefined,
        });
        navigate(loginDestination(session, returnTo), {
          replace: true,
          state: afterSignInState(location.state),
        });
        return;
      }
      // Older API or a session that could not be started: the account exists, so log in.
      navigate("/login", {
        replace: true,
        state: {
          registrationComplete: true,
          verificationEmailSent: result.verificationEmailSent === true,
          ...authLinkState(location.state),
        },
      });
    } catch (failure) {
      setError(
        userMessage(
          failure,
          "We could not create your account. Please try again.",
        ),
      );
    } finally {
      pending.current = false;
      setIsLoading(false);
    }
  }

  return (
    <AuthPage
      illustration={{
        src: "/images/auth/welcome-to-learning.jpg",
        // Flipped so the character points towards the form on the right.
        mirrored: true,
        // Plain illustration beside the form (no brand panel).
        plain: true,
        title: "A new chapter starts here.",
        description:
          "Find a course that interests you and learn at your own pace.",
        source:
          "https://www.vecteezy.com/vector-art/10837960-young-muslim-woman-in-hijab-smiling-and-pointing-finger-to-the-side-vector-illustration-free-download",
      }}
      title="Create your account"
      description={
        buying
          ? `Create your account to buy ${buying}. You'll go straight to payment next.`
          : "Learn at your pace or apply to teach. Start with one account."
      }
      footer={
        <>
          Already have an account?{" "}
          <Link
            to="/login"
            state={authLinkState(location.state)}
            className="font-semibold text-primary hover:underline"
          >
            Log in
          </Link>
        </>
      }
    >
      {error && (
        <p
          id="register-error"
          role="alert"
          className="mb-5 flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      <GoogleSignIn
        disabled={isLoading}
        onBusyChange={setIsLoading}
        returnTo={returnTo}
        returnState={afterSignInState(location.state)}
      />
      <form
        onSubmit={submit}
        noValidate
        aria-label="Create account"
        aria-busy={isLoading || undefined}
        aria-describedby={error ? "register-error" : undefined}
      >
        <div className="space-y-5">
          <AuthInput
            id="register-name"
            name="name"
            label="Full name"
            placeholder="Your full name"
            autoComplete="name"
            autoCapitalize="words"
            maxLength={120}
            required
            value={name}
            error={fieldErrors.name}
            onChange={edit("name", setName)}
            disabled={isLoading}
          />
          <AuthInput
            id="register-email"
            name="email"
            label="Email address"
            placeholder="you@example.com"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
            required
            value={email}
            error={fieldErrors.email}
            onChange={edit("email", setEmail)}
            disabled={isLoading}
          />
          <AuthInput
            id="register-password"
            name="password"
            label="Password"
            placeholder="Create a password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            hint="Use at least 8 characters."
            required
            value={password}
            error={fieldErrors.password}
            onChange={edit("password", setPassword)}
            disabled={isLoading}
          />
        </div>
        <AsyncButton
          type="submit"
          loading={isLoading}
          loadingLabel="Creating account…"
          className="auth-submit"
        >
          Create account
        </AsyncButton>
      </form>
      {/* Creating an account by either method means accepting the Terms. */}
      <p className="auth-privacy-note">
        Your account is free. By creating an account or continuing with Google,
        you agree to our <Link to="/terms">Terms and conditions</Link> and
        confirm you have read our <Link to="/privacy">Privacy policy</Link>.
      </p>
    </AuthPage>
  );
}
