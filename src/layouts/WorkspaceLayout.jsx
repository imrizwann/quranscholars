import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import CollapsibleSidebar, {
  HamburgerIcon,
  SidebarToggle,
} from "@/components/navigation/CollapsibleSidebar.jsx";
import WorkspaceAccountMenu from "./WorkspaceAccountMenu.jsx";
import InstructorAgreementPrompt from "@/features/legal/InstructorAgreementPrompt.jsx";
import Brand from "@/components/branding/Brand.jsx";
import {
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  ChevronRight,
  CircleDollarSign,
  GraduationCap,
  LayoutDashboard,
  Mail,
  Megaphone,
  MessageCircleQuestionMark,
  Settings,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useGetQuestionSummaryQuery } from "@/services/api/questionsApi.js";
import "./workspace.css";

const studentLinks = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/dashboard/learning", label: "My learning", icon: BookOpen },
  {
    to: "/dashboard/questions",
    label: "Questions",
    icon: MessageCircleQuestionMark,
    questions: "learner",
  },
  { to: "/dashboard/progress", label: "Progress", icon: BarChart3 },
  { to: "/dashboard/certificates", label: "Certificates", icon: Award },
  { to: "/dashboard/purchases", label: "Purchases", icon: CircleDollarSign },
  // Deferred until these workflows are implemented (retain their pages in source).
  // { to: "/dashboard/assignments", label: "Assignments", icon: ClipboardCheck },
  // { to: "/dashboard/wishlist", label: "Wishlist", icon: Library },
];
const instructorLinks = [
  { to: "/instructor/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/instructor/courses", label: "Courses", icon: BookOpen },
  // { to: "/instructor/live-classes", label: "Live classes", icon: Radio },
  { to: "/instructor/students", label: "Students", icon: Users },
  {
    to: "/instructor/questions",
    label: "Questions",
    icon: MessageCircleQuestionMark,
    questions: "instructor",
  },
  // { to: "/instructor/assignments", label: "Assignments", icon: ClipboardCheck },
  // { to: "/instructor/resources", label: "Resources", icon: Library },
  { to: "/instructor/earnings", label: "Earnings", icon: CircleDollarSign },
  { to: "/instructor/analytics", label: "Analytics", icon: BarChart3 },
  // { to: "/instructor/reviews", label: "Reviews", icon: MessageSquareText },
];

const adminLinks = [
  { to: "/admin/operations", label: "Operations", icon: ShieldCheck },
  { to: "/admin/revenue", label: "Revenue & payouts", icon: CircleDollarSign },
  {
    to: "/admin/questions",
    label: "Questions",
    icon: MessageCircleQuestionMark,
  },
  { to: "/admin/marketing", label: "Marketing", icon: Megaphone },
  { to: "/admin/emails", label: "Emails", icon: Mail },
  {
    to: "/admin/instructor-applications",
    label: "Instructor applications",
    icon: GraduationCap,
  },
];

// The desktop sidebar starts as icons only for instructors and admins (more room for
// tables) and with labels for learners. Each workspace remembers its own choice.
const sidebarKey = (type) => `darslearn:sidebar-collapsed:${type}`;

function readSidebarCollapsed(type) {
  const fallback = type !== "student";
  try {
    const stored = localStorage.getItem(sidebarKey(type));
    return stored === null ? fallback : stored === "true";
  } catch {
    return fallback;
  }
}

function saveSidebarCollapsed(type, value) {
  try {
    localStorage.setItem(sidebarKey(type), String(value));
  } catch {
    // Storage can be blocked (private mode); the sidebar still works for this visit.
  }
}

// Unread replies for a learner, waiting questions for an instructor.
function QuestionCount({ role }) {
  const { currentData } = useGetQuestionSummaryQuery(role);
  const count =
    (role === "learner" ? currentData?.unread : currentData?.waiting) || 0;
  if (!count) return null;
  return (
    <b className="workspace-nav-count">
      <span className="sr-only">
        {role === "learner" ? "New replies: " : "Waiting: "}
      </span>
      {count > 99 ? "99+" : count}
    </b>
  );
}

function WorkspaceSidebar({
  instructor,
  admin,
  onNavigate,
  mobile = false,
  collapsed = false,
}) {
  const base = admin ? "/admin" : instructor ? "/instructor" : "/dashboard";
  const { pathname } = useLocation();
  const links = admin
    ? adminLinks
    : instructor
      ? instructorLinks
      : studentLinks;
  const role = admin ? "Admin" : instructor ? "Instructor" : "Learner";
  const renderLink = ({ icon: Icon, questions, ...link }) => (
    <NavLink
      key={link.to}
      {...link}
      onClick={onNavigate}
      aria-label={questions ? undefined : link.label}
      title={collapsed ? link.label : undefined}
      className={({ isActive }) =>
        `workspace-nav-link${isActive || (instructor && pathname === "/instructor" && link.label === "Overview") ? " is-active" : ""}`
      }
    >
      <Icon size={18} aria-hidden="true" />
      <span>{link.label}</span>
      {questions && <QuestionCount role={questions} />}
    </NavLink>
  );
  return (
    <div className="workspace-sidebar">
      <div className="workspace-brand-row">
        <NavLink
          to="/"
          className="workspace-brand"
          onClick={onNavigate}
          aria-label="DarsLearn home"
          title={collapsed ? "DarsLearn home" : undefined}
        >
          <Brand />
        </NavLink>
        {mobile && (
          <Dialog.Close
            className="workspace-icon-button"
            aria-label="Close navigation"
          >
            <X size={20} />
          </Dialog.Close>
        )}
      </div>
      <div
        className="workspace-role"
        title={collapsed ? `${role} workspace` : undefined}
      >
        <GraduationCap size={17} aria-hidden="true" />
        <span>{role} workspace</span>
      </div>
      <nav aria-label={`${role} navigation`} className="workspace-navigation">
        <p className="workspace-nav-caption">
          {admin ? "Administration" : instructor ? "Teaching" : "Your learning"}
        </p>
        {links.map(renderLink)}
        <p className="workspace-nav-caption workspace-account-caption">
          Account
        </p>
        {[
          { to: `${base}/profile`, label: "Profile", icon: UserRound },
          { to: `${base}/settings`, label: "Settings", icon: Settings },
        ].map(renderLink)}
      </nav>
      <div className="workspace-sidebar-footer">
        <p>
          Learn with purpose.
          <br />
          Grow with every lesson.
        </p>
        <NavLink
          to="/"
          onClick={onNavigate}
          aria-label="Back to website"
          title={collapsed ? "Back to website" : undefined}
        >
          <span>Back to website</span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </NavLink>
      </div>
    </div>
  );
}

export default function WorkspaceLayout({ type = "student" }) {
  const instructor = type === "instructor";
  const admin = type === "admin";
  // Keyed by workspace: React can keep this layout mounted when moving between
  // the learner, instructor and admin areas, so one shared value would carry over.
  const [sidebarChoices, setSidebarChoices] = useState({});
  const collapsed = sidebarChoices[type] ?? readSidebarCollapsed(type);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  const base = admin ? "/admin" : instructor ? "/instructor" : "/dashboard";
  const closeNavigation = useCallback(() => setMobileOpen(false), []);
  const activeLink = [
    ...(admin ? adminLinks : instructor ? instructorLinks : studentLinks),
    { to: `${base}/profile`, label: "Profile" },
    { to: `${base}/settings`, label: "Settings" },
  ].find((link) =>
    link.end ? pathname === link.to : pathname.startsWith(link.to),
  );

  useEffect(() => {
    closeNavigation();
  }, [pathname, closeNavigation]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) closeNavigation();
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [closeNavigation]);

  return (
    <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
      <div className="workspace-shell">
        <a href="#workspace-content" className="workspace-skip-link">
          Skip to content
        </a>
        <CollapsibleSidebar
          id="workspace-desktop-navigation"
          className="workspace-desktop-sidebar"
          collapsed={collapsed}
        >
          <WorkspaceSidebar
            instructor={instructor}
            admin={admin}
            collapsed={collapsed}
          />
        </CollapsibleSidebar>
        <Dialog.Portal>
          <Dialog.Backdrop className="workspace-mobile-backdrop" />
          <Dialog.Popup
            id="workspace-mobile-navigation"
            className="workspace-mobile-drawer"
          >
            <Dialog.Title className="sr-only">
              Workspace navigation
            </Dialog.Title>
            <WorkspaceSidebar
              instructor={instructor}
              admin={admin}
              mobile
              onNavigate={closeNavigation}
            />
          </Dialog.Popup>
        </Dialog.Portal>
        <div className="workspace-body">
          <header className="workspace-topbar">
            <div className="workspace-breadcrumb">
              <SidebarToggle
                className="workspace-desktop-toggle"
                collapsed={collapsed}
                onToggle={() => {
                  const next = !collapsed;
                  setSidebarChoices((choices) => ({
                    ...choices,
                    [type]: next,
                  }));
                  saveSidebarCollapsed(type, next);
                }}
                controls="workspace-desktop-navigation"
              />
              <Dialog.Trigger
                className="workspace-icon-button workspace-menu-button"
                aria-label="Open navigation"
                aria-expanded={mobileOpen}
                aria-controls="workspace-mobile-navigation"
              >
                <HamburgerIcon />
              </Dialog.Trigger>
              <span>
                {admin ? "Admin" : instructor ? "Instructor" : "My workspace"}
              </span>
              <ChevronRight size={14} aria-hidden="true" />
              <strong>{activeLink?.label || "Overview"}</strong>
            </div>
            <WorkspaceAccountMenu type={type} />
          </header>
          <div id="workspace-content" tabIndex={-1}>
            {instructor && <InstructorAgreementPrompt />}
            <Outlet />
          </div>
        </div>
      </div>
    </Dialog.Root>
  );
}
