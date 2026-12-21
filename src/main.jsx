import React, { lazy } from "react";
import ReactDOM from "react-dom/client";
import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
} from "react-router-dom";
import { Provider } from "react-redux";
import App from "@/app/App.jsx";
import "@/styles/globals.css";
import { store } from "@/app/store.js";
import ProtectedRoute from "@/components/guards/ProtectedRoute.jsx";
import AdminRoute from "@/components/guards/AdminRoute.jsx";
import InstructorCourseAccess from "@/features/instructor-courses/InstructorCourseAccess.jsx";
import NotLoggedIn from "@/components/guards/NotLoggedIn.jsx";
import CourseRouteRedirect from "@/components/navigation/CourseRouteRedirect.jsx";
import AccountRedirect from "@/components/navigation/AccountRedirect.jsx";
import RouteErrorPage from "@/components/feedback/RouteErrorPage.jsx";
const Home = lazy(() => import("@/pages/home/Home.jsx"));
const CoursePolicy = lazy(() => import("@/pages/legal/CoursePolicy.jsx"));
const AdminOperations = lazy(
  () => import("@/pages/instructor/AdminOperations.jsx"),
);
const AdminMarketing = lazy(
  () => import("@/pages/instructor/AdminMarketing.jsx"),
);
const AdminEmails = lazy(() => import("@/pages/instructor/AdminEmails.jsx"));
const AdChoices = lazy(() => import("@/pages/legal/AdChoices.jsx"));
const EmailPreferences = lazy(
  () => import("@/pages/legal/EmailPreferences.jsx"),
);
const RevenueDashboard = lazy(
  () => import("@/features/revenue/RevenueDashboard.jsx"),
);
const Services = lazy(() => import("@/pages/services/Services.jsx"));
const ServicesList = lazy(() => import("@/pages/services/ServicesList.jsx"));
const About = lazy(() => import("@/pages/about/About.jsx"));
const Contact = lazy(() => import("@/pages/contact/Contact.jsx"));
const Donate = lazy(() => import("@/pages/donate/Donate.jsx"));
const Mission = lazy(() => import("@/pages/about/Mission.jsx"));
const Login = lazy(() => import("@/pages/auth/Login.jsx"));
const Register = lazy(() => import("@/pages/auth/Register.jsx"));
const ForgotPassword = lazy(() => import("@/pages/auth/ForgotPassword.jsx"));
const ResetPassword = lazy(() => import("@/pages/auth/ResetPassword.jsx"));
const VerifyEmail = lazy(() => import("@/pages/auth/VerifyEmail.jsx"));

const RecordedCourses = lazy(
  () => import("@/pages/recorded-courses/RecordedCourses.jsx"),
);
const RecordedCourseDetails = lazy(
  () => import("@/pages/recorded-courses/RecordedCourseDetails.jsx"),
);
const RecordedCoursePlayer = lazy(
  () => import("@/pages/recorded-courses/RecordedCoursePlayer.jsx"),
);
const MyLearning = lazy(() => import("@/pages/account/MyLearning.jsx"));
const Certificates = lazy(
  () => import("@/pages/certificates/Certificates.jsx"),
);
const CertificateView = lazy(
  () => import("@/pages/certificates/CertificateView.jsx"),
);
const VerifyCertificate = lazy(
  () => import("@/pages/certificates/VerifyCertificate.jsx"),
);
// Post-MVP: live classes have no API-backed scheduling or classroom access yet.
// const LiveClasses = lazy(() => import("@/pages/live-classes/LiveClasses.jsx"));
// const LiveClassDetails = lazy(() => import("@/pages/live-classes/LiveClassDetails.jsx"));
// const Classroom = lazy(() => import("@/pages/live-classes/Classroom.jsx"));
const Instructors = lazy(() => import("@/pages/instructors/Instructors.jsx"));
const InstructorProfile = lazy(
  () => import("@/pages/instructors/InstructorProfile.jsx"),
);
const GetStarted = lazy(() => import("@/pages/onboarding/GetStarted.jsx"));
const StudentStart = lazy(() =>
  import("@/pages/onboarding/GetStarted.jsx").then((m) => ({
    default: m.StudentStart,
  })),
);
const InstructorStart = lazy(() =>
  import("@/pages/onboarding/GetStarted.jsx").then((m) => ({
    default: m.InstructorStart,
  })),
);
const WorkspaceLayout = lazy(() => import("@/layouts/WorkspaceLayout.jsx"));
const StudentDashboard = lazy(
  () => import("@/pages/dashboard/StudentDashboard.jsx"),
);
const StudentSectionPage = lazy(
  () => import("@/pages/dashboard/StudentSectionPage.jsx"),
);
const LearnerQuestions = lazy(() =>
  import("@/pages/account/QuestionPages.jsx").then((m) => ({
    default: m.LearnerQuestions,
  })),
);
const InstructorQuestions = lazy(() =>
  import("@/pages/account/QuestionPages.jsx").then((m) => ({
    default: m.InstructorQuestions,
  })),
);
const AdminQuestions = lazy(() =>
  import("@/pages/account/QuestionPages.jsx").then((m) => ({
    default: m.AdminQuestions,
  })),
);
const InstructorDashboard = lazy(() =>
  import("@/pages/instructor/InstructorPages.jsx").then((m) => ({
    default: m.InstructorDashboard,
  })),
);
const InstructorSectionPage = lazy(() =>
  import("@/pages/instructor/InstructorPages.jsx").then((m) => ({
    default: m.InstructorSectionPage,
  })),
);
// The live-class CreationWizard remains in InstructorPages.jsx for later.
const InstructorApplication = lazy(
  () => import("@/pages/instructor/InstructorApplication.jsx"),
);
const InstructorCourses = lazy(
  () => import("@/pages/instructor/InstructorCourses.jsx"),
);
const CreateRecordedCourse = lazy(
  () => import("@/pages/instructor/CreateRecordedCourse.jsx"),
);
const RecordedCourseWorkspace = lazy(
  () => import("@/pages/instructor/RecordedCourseWorkspace.jsx"),
);
const VideoDeletionStatus = lazy(
  () => import("@/pages/instructor/VideoDeletionStatus.jsx"),
);
const PrivacyPolicy = lazy(() => import("@/pages/legal/PrivacyPolicy.jsx"));
const LegalPolicyPage = lazy(() => import("@/pages/legal/LegalPolicyPage.jsx"));
const AccountProfilePage = lazy(() =>
  import("@/pages/account/AccountPages.jsx").then((m) => ({
    default: m.AccountProfilePage,
  })),
);
const AccountSettingsPage = lazy(() =>
  import("@/pages/account/AccountPages.jsx").then((m) => ({
    default: m.AccountSettingsPage,
  })),
);
const NotFound = lazy(() => import("@/pages/errors/NotFound.jsx"));

const InteractiveLesson = lazy(
  () => import("@/pages/services/InteractiveLesson.jsx"),
);
const EducationalResources = lazy(
  () => import("@/pages/services/EducationalResources.jsx"),
);
const SpiritualDevelopment = lazy(
  () => import("@/pages/services/SpiritualDevelopment.jsx"),
);
const CommunityEngagements = lazy(
  () => import("@/pages/services/CommunityEngagements.jsx"),
);
const PersonalGuidance = lazy(
  () => import("@/pages/services/PersonalGuidance.jsx"),
);
const LanguageSupport = lazy(
  () => import("@/pages/services/LanguageSupport.jsx"),
);
const FamilyFocused = lazy(() => import("@/pages/services/FamilyFocused.jsx"));
const IslamicEvents = lazy(() => import("@/pages/services/IslamicEvents.jsx"));
const YouthPrograms = lazy(() => import("@/pages/services/YouthPrograms.jsx"));
const AccountDeleted = lazy(() => import("@/pages/account/AccountDeleted.jsx"));
// const Blogs = lazy(() => import("@/pages/blog/Blogs.jsx"));

const AdminInstructorApplications = lazy(
  () => import("@/pages/instructor/AdminInstructorApplications.jsx"),
);
const AdminInstructorApplication = lazy(
  () => import("@/pages/instructor/AdminInstructorApplication.jsx"),
);

const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        path: "/",
        index: true,
        element: <Home />,
      },
      // Demo pages are for local development, never the released application.
      ...(import.meta.env.DEV
        ? [
            {
              path: "example-theme",
              element: React.createElement(
                lazy(() => import("./assets/example themes/berry-sand-lms")),
              ),
            },
            {
              path: "test",
              element: React.createElement(
                lazy(() => import("@/pages/dev/TestPage.jsx")),
              ),
            },
          ]
        : []),
      {
        path: "courses",
        element: <RecordedCourses />,
      },
      {
        path: "courses/self-paced",
        element: <CourseRouteRedirect basePath="/courses" />,
      },
      {
        path: "courses/self-paced/:slug",
        element: <CourseRouteRedirect basePath="/courses" includeSlug />,
      },
      {
        path: "courses/live",
        element: <Navigate to="/courses" replace />,
      },
      {
        path: "courses/live/:slug",
        element: <Navigate to="/courses" replace />,
      },
      {
        path: "recorded-courses",
        element: <CourseRouteRedirect basePath="/courses" />,
      },
      {
        path: "recorded-courses/:slug",
        element: <CourseRouteRedirect basePath="/courses" includeSlug />,
      },
      { path: "courses/:slug", element: <RecordedCourseDetails /> },
      // { path: "live-classes", element: <LiveClasses /> },
      // { path: "live-classes/:slug", element: <LiveClassDetails /> },
      { path: "live-classes/*", element: <Navigate to="/courses" replace /> },
      { path: "instructors", element: <Instructors /> },
      { path: "instructors/:slug", element: <InstructorProfile /> },
      { path: "get-started", element: <GetStarted /> },
      { path: "get-started/student", element: <StudentStart /> },
      { path: "get-started/instructor", element: <InstructorStart /> },
      {
        path: "my-learning",
        element: (
          <ProtectedRoute>
            <CourseRouteRedirect basePath="/dashboard/learning" />
          </ProtectedRoute>
        ),
      },
      {
        path: "learn/:courseSlug",
        element: (
          <ProtectedRoute>
            <RecordedCoursePlayer />
          </ProtectedRoute>
        ),
      },
      {
        path: "learn/:courseSlug/:lessonId",
        element: <ProtectedRoute>{<RecordedCoursePlayer />}</ProtectedRoute>,
      },
      {
        path: "learn/:courseSlug/lesson/:lessonId",
        element: <ProtectedRoute>{<RecordedCoursePlayer />}</ProtectedRoute>,
      },
      // { path: "classroom/:liveClassSlug", element: <Classroom /> },
      {
        path: "classroom/*",
        element: <Navigate to="/dashboard/learning" replace />,
      },
      {
        path: "dashboard",
        element: (
          <ProtectedRoute>
            <WorkspaceLayout type="student" />
          </ProtectedRoute>
        ),
        children: [
          { index: true, element: <StudentDashboard /> },
          { path: "learning", element: <MyLearning /> },
          { path: "questions", element: <LearnerQuestions /> },
          { path: "progress", element: <StudentSectionPage /> },
          { path: "certificates", element: <Certificates /> },
          { path: "certificates/:code", element: <CertificateView /> },
          { path: "purchases", element: <StudentSectionPage /> },
          // Placeholder implementations remain in StudentSectionPage.jsx.
          ...["assignments", "wishlist"].map((path) => ({
            path,
            element: <Navigate to="/dashboard/learning" replace />,
          })),
          { path: "profile", element: <StudentSectionPage /> },
          { path: "settings", element: <StudentSectionPage /> },
        ],
      },
      { path: "instructor/application", element: <InstructorApplication /> },
      {
        path: "instructor",
        element: (
          <InstructorCourseAccess>
            <WorkspaceLayout type="instructor" />
          </InstructorCourseAccess>
        ),
        children: [
          { index: true, element: <InstructorDashboard /> },
          { path: "dashboard", element: <InstructorDashboard /> },
          {
            path: "courses",
            element: <InstructorCourses />,
          },
          {
            path: "courses/new",
            element: <CreateRecordedCourse />,
          },
          {
            path: "courses/deletions/:deletionId",
            element: <VideoDeletionStatus />,
          },
          {
            path: "courses/:courseId",
            element: <RecordedCourseWorkspace />,
          },
          // { path: "live-classes", element: <InstructorSectionPage /> },
          // { path: "live-classes/new", element: <CreationWizard type="live" /> },
          {
            path: "live-classes/*",
            element: <Navigate to="/instructor/courses" replace />,
          },
          { path: "students", element: <InstructorSectionPage /> },
          { path: "questions", element: <InstructorQuestions /> },
          ...["assignments", "resources", "reviews"].map((path) => ({
            path,
            element: <Navigate to="/instructor/courses" replace />,
          })),
          { path: "earnings", element: <InstructorSectionPage /> },
          { path: "analytics", element: <InstructorSectionPage /> },
          { path: "profile", element: <InstructorSectionPage /> },
          { path: "settings", element: <InstructorSectionPage /> },
        ],
      },
      {
        path: "services",
        element: <Services />,
        children: [
          { index: true, element: <ServicesList /> },
          {
            path: "courses",
            element: <Navigate to="/courses" replace />,
          },
          {
            path: "courses/:slug",
            element: <Navigate to="/courses" replace />,
          },
          {
            path: "interactive-lessons",
            element: <InteractiveLesson />,
          },
          {
            path: "educational-resources",
            element: <EducationalResources />,
          },
          {
            path: "spiritual-development",
            element: <SpiritualDevelopment />,
          },
          {
            path: "community-engagement",
            element: <CommunityEngagements />,
          },
          {
            path: "personal-guidance",
            element: <PersonalGuidance />,
          },
          {
            path: "language-support",
            element: <LanguageSupport />,
          },
          {
            path: "family-focused-services",
            element: <FamilyFocused />,
          },
          {
            path: "islamic-events",
            element: <IslamicEvents />,
          },
          {
            path: "youth-programs",
            element: <YouthPrograms />,
          },
        ],
      },
      {
        path: "blogs",
        element: <Navigate to="/courses" replace />,
      },
      { path: "about", element: <About /> },
      { path: "mission", element: <Mission /> },
      { path: "contact", element: <Contact /> },
      { path: "donate", element: <Donate /> },
      {
        path: "account-deleted",
        element: <AccountDeleted />,
      },
      {
        path: "admission",
        // Retired pages remain in source; existing bookmarks use the current flow.
        element: <Navigate to="/courses" replace />,
      },
      {
        path: "login",
        element: <NotLoggedIn>{<Login />}</NotLoggedIn>,
      },
      {
        path: "register",
        element: <NotLoggedIn>{<Register />}</NotLoggedIn>,
      },

      { path: "/privacy", element: <PrivacyPolicy /> },
      { path: "/ad-choices", element: <AdChoices /> },
      { path: "/email-preferences", element: <EmailPreferences /> },
      { path: "/course-policy", element: <CoursePolicy /> },
      { path: "/terms", element: <LegalPolicyPage document="terms" /> },
      {
        path: "/instructor-agreement",
        element: <LegalPolicyPage document="instructor-agreement" />,
      },
      {
        path: "/share/courses/:slug",
        element: <CourseRouteRedirect basePath="/courses" includeSlug />,
      },
      { path: "/forgot-password", element: <ForgotPassword /> },
      { path: "/reset-password", element: <ResetPassword /> },
      { path: "/verify-email", element: <VerifyEmail /> },
      { path: "/verify", element: <VerifyCertificate /> },
      { path: "/verify/:code", element: <VerifyCertificate /> },
      {
        // Profile now lives in each workspace; this keeps old links working.
        path: "/profile",
        element: (
          <ProtectedRoute>
            <AccountRedirect />
          </ProtectedRoute>
        ),
      },
      {
        path: "/admin/profile",
        element: (
          <AdminRoute>
            <WorkspaceLayout type="admin" />
          </AdminRoute>
        ),
        children: [{ index: true, element: <AccountProfilePage /> }],
      },
      {
        path: "/admin/settings",
        element: (
          <AdminRoute>
            <WorkspaceLayout type="admin" />
          </AdminRoute>
        ),
        children: [{ index: true, element: <AccountSettingsPage /> }],
      },
      {
        path: "/admin/admissions",
        element: (
          <AdminRoute>
            <Navigate to="/admin/instructor-applications" replace />
          </AdminRoute>
        ),
      },
      {
        path: "/admin/revenue",
        element: (
          <AdminRoute>
            <WorkspaceLayout type="admin" />
          </AdminRoute>
        ),
        children: [{ index: true, element: <RevenueDashboard admin /> }],
      },
      {
        path: "/admin/operations",
        element: (
          <AdminRoute>
            <WorkspaceLayout type="admin" />
          </AdminRoute>
        ),
        children: [{ index: true, element: <AdminOperations /> }],
      },
      {
        path: "/admin/marketing",
        element: (
          <AdminRoute>
            <WorkspaceLayout type="admin" />
          </AdminRoute>
        ),
        children: [{ index: true, element: <AdminMarketing /> }],
      },
      {
        path: "/admin/questions",
        element: (
          <AdminRoute>
            <WorkspaceLayout type="admin" />
          </AdminRoute>
        ),
        children: [{ index: true, element: <AdminQuestions /> }],
      },
      {
        path: "/admin/emails",
        element: (
          <AdminRoute>
            <WorkspaceLayout type="admin" />
          </AdminRoute>
        ),
        children: [{ index: true, element: <AdminEmails /> }],
      },
      {
        path: "/admin/instructor-applications",
        element: (
          <AdminRoute>
            <WorkspaceLayout type="admin" />
          </AdminRoute>
        ),
        children: [
          { index: true, element: <AdminInstructorApplications /> },
          { path: ":id", element: <AdminInstructorApplication /> },
        ],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Provider store={store}>
      <RouterProvider router={router}>
        <App />
      </RouterProvider>
    </Provider>
  </React.StrictMode>,
);
