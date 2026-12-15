import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Camera,
  CheckCheck,
  CircleCheck,
  KeyRound,
  LogOut,
  MailWarning,
  PenLine,
  Trash2,
  Upload,
} from "lucide-react";
import { WorkspacePage } from "@/components/lms/WorkspaceUI.jsx";
import AsyncButton from "@/components/ui/AsyncButton.jsx";
import AvatarImage from "@/features/profile/components/AvatarImage.jsx";
import LearnerProfileForm from "@/features/profile/components/LearnerProfileForm.jsx";
import SocialLinksForm from "@/features/profile/components/SocialLinksForm.jsx";
import TeachingProfileForm from "@/features/profile/components/TeachingProfileForm.jsx";
import ProfileDeleteModal from "@/features/profile/components/ProfileDeleteModal.jsx";
import TeachingCard from "@/features/profile/components/TeachingCard.jsx";
import useAvatarUpload from "@/features/profile/useAvatarUpload.js";
import useProfilePhoto from "@/features/profile/useProfilePhoto.js";
import { getProfileInitials } from "@/features/profile/profile-initials.js";
import useSignOut from "@/features/auth/useSignOut.js";
import learnerApi from "@/services/api/user/learnerApi.js";
import userAuthApi, {
  useForgotPasswordMutation,
  useRequestEmailVerificationMutation,
} from "@/services/api/user/userAuthApis.js";
import { userMessage } from "@/lib/user-messages.js";
import { profilePath, settingsPath } from "@/features/profile/account-paths.js";
import {
  cleanPersonName,
  personNameError,
} from "@/features/profile/person-name.js";
import { setUser } from "@/store/slices/userSlice.js";
import "./profile.css";
import "./account.css";

const isLearner = (role) => !["instructor", "admin"].includes(role);
const roleLabel = (role) =>
  ({
    admin: "Administrator",
    instructor: "Instructor",
    user: "Learner",
    student: "Learner",
  })[role] || "Member";

/* ---------- Profile (/dashboard, /instructor or /admin + /profile) ---------- */

function IdentityCard({ user }) {
  const photo = useProfilePhoto();
  const upload = useAvatarUpload();
  const name = user?.name?.trim() || "Your account";
  return (
    <section
      className="studio-panel account-identity"
      aria-labelledby="account-name"
      aria-busy={upload.isUploading || undefined}
    >
      <div className="account-identity-head">
        <div className="profile-photo account-photo">
          <AvatarImage
            src={upload.previewUrl || photo.data?.url}
            alt={`${name}'s profile photo`}
            size={88}
            className="profile-avatar-image"
            fallback={
              <span aria-hidden="true">{getProfileInitials(user?.name)}</span>
            }
          />
          <button
            type="button"
            className="profile-photo-edit"
            onClick={upload.openPicker}
            disabled={upload.isUploading}
            aria-label={
              photo.data?.url
                ? "Change profile photo"
                : "Choose a profile photo"
            }
          >
            <Camera size={15} aria-hidden="true" />
          </button>
        </div>
        <div className="account-identity-copy">
          <h2 id="account-name">{name}</h2>
          <p>{user?.email || "Email not provided"}</p>
          <div className="profile-badges">
            <span className="profile-badge" data-tone="role">
              {roleLabel(user?.role)}
            </span>
            {user?.emailVerified ? (
              <span className="profile-badge" data-tone="approved">
                <BadgeCheck size={14} aria-hidden="true" />
                Email verified
              </span>
            ) : (
              <Link
                to={settingsPath(user?.role)}
                className="profile-badge"
                data-tone="pending"
              >
                <MailWarning size={14} aria-hidden="true" />
                Verify your email
              </Link>
            )}
          </div>
        </div>
      </div>
      {/* The camera button on the photo opens this picker; Save and Cancel appear once an image is chosen. */}
      <input
        ref={upload.fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={upload.chooseImage}
        aria-label="Choose a profile photo"
        disabled={upload.isUploading}
      />
      <div
        className="account-photo-controls"
        data-pending={upload.file ? "" : undefined}
      >
        <p>
          {upload.file
            ? `Previewing ${upload.file.name}. Save it to update your photo everywhere on DarsLearn.`
            : "To change your photo, use the camera button. JPG, PNG or WebP, up to 3 MB."}
          {!upload.file &&
            user?.role === "instructor" &&
            " Your name and photo also appear on your public instructor profile and course pages."}
        </p>
        {upload.file && (
          <div className="profile-actions">
            <AsyncButton
              className="cw-button cw-primary"
              loading={upload.isUploading}
              loadingLabel="Saving photo"
              onClick={upload.savePhoto}
            >
              <Upload size={16} aria-hidden="true" />
              Save photo
            </AsyncButton>
            <button
              type="button"
              className="cw-button"
              disabled={upload.isUploading}
              onClick={upload.cancel}
            >
              Cancel
            </button>
          </div>
        )}
      </div>
      {upload.error && (
        <p className="profile-feedback profile-feedback-error" role="alert">
          {upload.error}
        </p>
      )}
      {upload.message && (
        <p className="profile-feedback" role="status">
          {upload.message}
        </p>
      )}
      {photo.isError && (
        <p className="profile-feedback profile-feedback-error" role="alert">
          Your saved photo could not be loaded.{" "}
          <button
            type="button"
            className="cw-text-link"
            onClick={photo.refetch}
          >
            Try again
          </button>
        </p>
      )}
    </section>
  );
}

function LearningSnapshot() {
  const query = learnerApi.endpoints.getLearnerAnalytics.useQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const summary = query.isError ? null : query.currentData?.summary;
  const items = [
    {
      icon: BookOpen,
      label: "Enrolled courses",
      value: summary?.totalEnrolledCourses,
    },
    {
      icon: CheckCheck,
      label: "Lessons completed",
      value: summary?.completedLessons,
    },
    {
      icon: CircleCheck,
      label: "Courses completed",
      value: summary?.completedCourses,
    },
  ];
  return (
    <section
      className="studio-panel account-snapshot"
      aria-labelledby="account-snapshot-title"
    >
      <h2 id="account-snapshot-title">Your learning</h2>
      {query.isError ? (
        <p className="account-muted">
          Your learning summary is unavailable right now.
        </p>
      ) : (
        <dl>
          {items.map(({ icon: Icon, label, value }) => (
            <div key={label}>
              <dt>
                <Icon size={16} aria-hidden="true" />
                {label}
              </dt>
              <dd>
                {value == null ? (
                  <span className="account-skeleton" role="status">
                    <span className="sr-only">Loading</span>
                  </span>
                ) : (
                  Number(value).toLocaleString()
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <Link to="/dashboard/progress" className="account-link">
        View your progress
        <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </section>
  );
}

export function AccountProfilePage() {
  const user = useSelector((state) => state.user.user);
  return (
    <WorkspacePage
      eyebrow="Account"
      title="Your profile"
      description="How you appear on DarsLearn, plus optional details that help us suggest the right courses."
    >
      <div className="account-page account-layout">
        <div className="account-main">
          <IdentityCard user={user} />
          {user?._id && <LearnerProfileForm key={user._id} />}
          {user?._id && user.role === "instructor" && (
            <>
              <TeachingProfileForm
                key={`teaching-${user._id}`}
                userId={user._id}
              />
              <SocialLinksForm key={`social-${user._id}`} userId={user._id} />
            </>
          )}
        </div>
        <aside
          className="account-side"
          aria-label="Learning and teaching summary"
        >
          {isLearner(user?.role) && <LearningSnapshot />}
          <TeachingCard user={user} />
        </aside>
      </div>
    </WorkspacePage>
  );
}

/* ---------- Settings ---------- */

// A small label on top, the value or explanation under it, and the action on the right.
function SettingRow({ title, action, children }) {
  return (
    <div className="setting-row">
      <div className="setting-body">
        <h3 className="setting-title">{title}</h3>
        {children}
      </div>
      {action && <div className="setting-action">{action}</div>}
    </div>
  );
}

function SettingNote({ note, id }) {
  if (!note.text) return null;
  return (
    <p
      id={id}
      className={`setting-note${note.error ? " is-error" : ""}`}
      role={note.error ? "alert" : "status"}
    >
      {note.text}
    </p>
  );
}

function NameSetting({ user }) {
  const dispatch = useDispatch();
  const [save, saving] =
    learnerApi.endpoints.updateLearnerProfile.useMutation();
  // null while viewing; the text being edited otherwise.
  const [draft, setDraft] = useState(null);
  const [note, setNote] = useState({ text: "", error: false });
  const pending = useRef(false);
  const input = useRef(null);
  const editButton = useRef(null);
  const returnFocus = useRef(false);
  const editing = draft !== null;
  const current = user?.name?.trim() || "";
  useEffect(() => {
    if (editing) input.current?.focus();
    else if (returnFocus.current) {
      returnFocus.current = false;
      editButton.current?.focus();
    }
  }, [editing]);
  function close() {
    returnFocus.current = true;
    setDraft(null);
  }
  function cancel() {
    if (saving.isLoading) return;
    setNote({ text: "", error: false });
    close();
  }
  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    const problem = personNameError(draft);
    if (problem) {
      setNote({ text: problem, error: true });
      input.current?.focus();
      return;
    }
    const name = cleanPersonName(draft);
    if (name === current) {
      cancel();
      return;
    }
    pending.current = true;
    setNote({ text: "", error: false });
    try {
      const result = await save({ name }).unwrap();
      // Update the signed-in user so the header and menus show the new name at once.
      dispatch(setUser({ ...user, name: result?.name || name }));
      setNote({ text: "Your name has been updated.", error: false });
      close();
    } catch (failure) {
      setNote({
        text: userMessage(
          failure,
          "We could not save your name. Please try again.",
        ),
        error: true,
      });
    } finally {
      pending.current = false;
    }
  }
  return (
    <SettingRow
      title="Name"
      action={
        !editing && (
          <button
            ref={editButton}
            type="button"
            className="cw-button setting-icon-button"
            aria-label="Edit name"
            title="Edit name"
            onClick={() => {
              setNote({ text: "", error: false });
              setDraft(current);
            }}
          >
            <PenLine size={17} aria-hidden="true" />
          </button>
        )
      }
    >
      {editing ? (
        <form
          className="setting-name-form"
          onSubmit={submit}
          onKeyDown={(event) => {
            if (event.key === "Escape") cancel();
          }}
          aria-busy={saving.isLoading || undefined}
          noValidate
        >
          <label className="sr-only" htmlFor="setting-name">
            Your name
          </label>
          <input
            ref={input}
            id="setting-name"
            name="name"
            className="profile-input"
            autoComplete="name"
            maxLength={80}
            value={draft}
            disabled={saving.isLoading}
            aria-invalid={note.error || undefined}
            aria-describedby={`setting-name-hint${note.text ? " setting-name-note" : ""}`}
            onChange={(event) => {
              setDraft(event.target.value);
              if (note.text) setNote({ text: "", error: false });
            }}
          />
          <p id="setting-name-hint" className="setting-hint">
            {user?.role === "instructor"
              ? "Shown on your profile, your public instructor profile and your course pages. New certificates use it by default."
              : "Shown on your profile. New certificates use it by default."}
          </p>
          <SettingNote note={note} id="setting-name-note" />
          <div className="setting-name-actions">
            <AsyncButton
              type="submit"
              className="cw-button cw-primary"
              loading={saving.isLoading}
              loadingLabel="Saving name"
            >
              Save
            </AsyncButton>
            <button
              type="button"
              className="cw-button"
              disabled={saving.isLoading}
              onClick={cancel}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="setting-value">{current || "Not provided"}</p>
          <SettingNote note={note} id="setting-name-note" />
        </>
      )}
    </SettingRow>
  );
}

function EmailSetting({ user }) {
  const dispatch = useDispatch();
  const [resend, sending] = useRequestEmailVerificationMutation();
  const [cooldown, setCooldown] = useState(0);
  const [note, setNote] = useState({ text: "", error: false });
  const pending = useRef(false);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  async function send() {
    if (pending.current || cooldown) return;
    pending.current = true;
    setNote({ text: "", error: false });
    try {
      const result = await resend().unwrap();
      setNote({
        text:
          result?.message || `We sent a verification link to ${user.email}.`,
        error: false,
      });
      setCooldown(60);
      dispatch(
        userAuthApi.endpoints.me.initiate(undefined, {
          subscribe: false,
          forceRefetch: true,
        }),
      );
    } catch (failure) {
      setNote({ text: userMessage(failure), error: true });
    } finally {
      pending.current = false;
    }
  }
  return (
    <SettingRow
      title="Email address"
      action={
        !user?.emailVerified && (
          <AsyncButton
            className="cw-button"
            loading={sending.isLoading}
            loadingLabel="Sending"
            disabled={cooldown > 0}
            onClick={send}
          >
            {cooldown
              ? `Send again in ${cooldown}s`
              : "Send verification email"}
          </AsyncButton>
        )
      }
    >
      <div className="setting-value-line">
        <p className="setting-value">{user?.email || "Not provided"}</p>
        {user?.emailVerified ? (
          <span className="profile-badge" data-tone="approved">
            <BadgeCheck size={14} aria-hidden="true" />
            Verified
          </span>
        ) : (
          <span className="profile-badge" data-tone="pending">
            <MailWarning size={14} aria-hidden="true" />
            Not verified yet
          </span>
        )}
      </div>
      <p className="setting-hint">
        To change your email, <Link to="/contact">contact our team</Link>.
      </p>
      <SettingNote note={note} />
    </SettingRow>
  );
}

function PasswordSetting({ email }) {
  const [request, sending] = useForgotPasswordMutation();
  const [note, setNote] = useState({ text: "", error: false });
  const pending = useRef(false);
  async function send() {
    if (pending.current || !email) return;
    pending.current = true;
    setNote({ text: "", error: false });
    try {
      await request(email.trim().toLowerCase()).unwrap();
      setNote({
        text: `We sent a reset link to ${email}. It expires in 30 minutes and works once. Check your spam folder too.`,
        error: false,
      });
    } catch (failure) {
      setNote({ text: userMessage(failure), error: true });
    } finally {
      pending.current = false;
    }
  }
  return (
    <SettingRow
      title="Password"
      action={
        <AsyncButton
          className="cw-button"
          loading={sending.isLoading}
          loadingLabel="Sending link"
          disabled={!email}
          onClick={send}
        >
          <KeyRound size={16} aria-hidden="true" />
          Send reset link
        </AsyncButton>
      }
    >
      <p className="setting-hint">
        We email you a secure link to choose a new password.
      </p>
      <SettingNote note={note} />
    </SettingRow>
  );
}

export function AccountSettingsPage() {
  const user = useSelector((state) => state.user.user);
  const { signOut, isSigningOut } = useSignOut();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const deleteButton = useRef(null);
  return (
    <WorkspacePage
      eyebrow="Account"
      title="Settings"
      description="Manage how you log in and keep your account secure."
    >
      <ProfileDeleteModal
        returnFocus={deleteButton}
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
      />
      <div className="account-page account-settings">
        <section
          className="studio-panel settings-group"
          aria-labelledby="settings-account-title"
        >
          <h2 id="settings-account-title">Account</h2>
          <NameSetting user={user} />
          <EmailSetting user={user} />
          <SettingRow
            title="Learning profile"
            action={
              <Link to={profilePath(user?.role)} className="cw-button">
                Edit profile
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            }
          >
            <p className="setting-hint">
              Photo, country and preferred language
            </p>
          </SettingRow>
        </section>

        <section
          className="studio-panel settings-group"
          aria-labelledby="settings-security-title"
        >
          <h2 id="settings-security-title">Login and security</h2>
          <PasswordSetting email={user?.email} />
          <SettingRow
            title="Log out"
            action={
              <AsyncButton
                className="cw-button"
                loading={isSigningOut}
                loadingLabel="Logging out"
                onClick={signOut}
              >
                <LogOut size={16} aria-hidden="true" />
                Log out
              </AsyncButton>
            }
          >
            <p className="setting-hint">
              Log out on this device. Your progress stays saved.
            </p>
          </SettingRow>
        </section>

        <section
          className="studio-panel settings-group settings-danger"
          aria-labelledby="settings-danger-title"
        >
          <h2 id="settings-danger-title">Delete account</h2>
          <SettingRow
            title="Delete your account"
            action={
              <button
                ref={deleteButton}
                type="button"
                className="cw-button cw-danger"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 size={16} aria-hidden="true" />
                Delete account
              </button>
            }
          >
            <p className="setting-hint">
              {user?.role === "instructor"
                ? "Permanently ends your access. Courses, including archived ones, need an instructor, so resolve course ownership with our team first. You will need your current password to confirm."
                : "Permanently ends your access to your courses and learning history. You will need your current password to confirm."}
            </p>
          </SettingRow>
        </section>
      </div>
    </WorkspacePage>
  );
}
