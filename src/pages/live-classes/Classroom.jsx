import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Menu,
  Radio,
  UserRound,
  X,
} from "lucide-react";
import {
  AssignmentCard,
  ResourceCard,
  ScheduleCard,
} from "@/components/lms/LmsComponents.jsx";
import {
  assignments,
  getLiveClass,
  resources,
  getClassSessions,
  formatSessionDate,
  formatSessionTime,
} from "@/data/lmsData.js";

const tabs = [
  "Overview",
  "Sessions",
  "Class outline",
  "Resources",
  "Assignments",
  "Announcements",
  "Attendance",
  "Instructor",
  "Class Access",
];
export default function Classroom() {
  const { liveClassSlug } = useParams();
  const item = getLiveClass(liveClassSlug);
  const [tab, setTab] = useState("Overview");
  const [open, setOpen] = useState(false);
  if (!item)
    return (
      <main className="grid min-h-screen place-items-center">
        <h1>Classroom not found</h1>
      </main>
    );
  const sessions = getClassSessions(item.id);
  const nextSession = sessions.find(
    (session) => new Date(session.endsAt) > new Date(),
  );
  const Nav = () => (
    <nav className="grid gap-1">
      {tabs.map((name) => (
        <button
          key={name}
          onClick={() => {
            setTab(name);
            setOpen(false);
          }}
          className={`min-h-11 rounded-lg px-3 text-left text-sm font-bold ${tab === name ? "bg-white/12 text-white" : "text-white/58 hover:bg-white/8 hover:text-white"}`}
        >
          {name}
        </button>
      ))}
    </nav>
  );
  return (
    <div className="min-h-screen bg-[#f5f7f5] text-foreground lg:grid lg:grid-cols-[17rem_1fr]">
      <aside className="hidden h-screen bg-[#082f2b] p-4 lg:sticky lg:top-0 lg:block">
        <Link
          to="/dashboard"
          className="mb-5 flex min-h-11 items-center gap-2 border-b border-white/10 pb-4 text-sm font-bold text-white/65 no-underline"
        >
          <ArrowLeft className="size-4" />
          Dashboard
        </Link>
        <p className="px-3 text-xs font-black uppercase tracking-[.14em] text-[#a6dace]">
          Classroom
        </p>
        <h1 className="mb-6 mt-2 px-3 font-display text-xl font-black text-white">
          {item.title}
        </h1>
        <Nav />
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 lg:hidden">
          <aside className="h-full w-[min(18rem,88vw)] bg-[#082f2b] p-4">
            <button
              onClick={() => setOpen(false)}
              className="ml-auto grid size-10 place-items-center text-white"
              aria-label="Close classroom navigation"
            >
              <X />
            </button>
            <h2 className="mb-5 font-display text-xl font-black text-white">
              {item.title}
            </h2>
            <Nav />
          </aside>
        </div>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between border-b border-border bg-white/90 px-4 backdrop-blur sm:px-6">
          <button
            onClick={() => setOpen(true)}
            className="grid size-10 place-items-center rounded-lg border border-border lg:hidden"
          >
            <Menu className="size-5" />
          </button>
          <p className="text-sm font-black">{tab}</p>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-black text-primary">
            Enrolled
          </span>
        </header>
        <main className="p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <h2 className="font-display text-3xl font-black">{tab}</h2>
            {tab === "Overview" && (
              <div className="mt-7 grid gap-6 xl:grid-cols-[1.25fr_.75fr]">
                <section className="rounded-2xl bg-[#082f2b] p-6 text-white sm:p-8">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-black uppercase tracking-[.14em] text-[#a6dace]">
                      Next session
                    </p>
                    <Radio className="size-5 text-[#f4c95d]" />
                  </div>
                  <h3 className="mt-5 font-display text-3xl font-black">
                    {nextSession?.title || "No upcoming session"}
                  </h3>
                  <p className="mt-3 text-sm font-semibold text-white/60">
                    with {item.instructor}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-5 text-sm font-bold">
                    <span className="flex gap-2">
                      <CalendarDays className="size-4 text-[#f4c95d]" />
                      {nextSession
                        ? formatSessionDate(nextSession, item.timezone)
                        : "Schedule to be announced"}
                    </span>
                    <span className="flex gap-2">
                      <Clock3 className="size-4 text-[#f4c95d]" />
                      {nextSession
                        ? formatSessionTime(nextSession, item.timezone)
                        : ""}{" "}
                      ? {item.timezone}
                    </span>
                  </div>
                  {item.accessMode === "platform" ? (
                    <button className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#f4c95d] px-5 text-sm font-black text-[#17372f]">
                      Join session <ExternalLink className="size-4" />
                    </button>
                  ) : (
                    <p className="mt-7 rounded-xl border border-white/10 bg-white/5 p-4 text-sm font-semibold text-white/65">
                      Your instructor shares class access externally. Check the
                      latest announcement before class.
                    </p>
                  )}
                </section>
                <section className="rounded-2xl border border-border bg-white p-6">
                  <h3 className="font-display text-xl font-black">
                    Your progress
                  </h3>
                  <div className="mt-5 flex items-end justify-between">
                    <span className="font-display text-4xl font-black">
                      25%
                    </span>
                    <span className="text-xs font-bold text-muted-foreground">
                      3 of 12 weeks
                    </span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full w-1/4 bg-primary" />
                  </div>
                  <div className="mt-6 border-t border-border pt-5">
                    <p className="flex gap-2 text-sm font-bold">
                      <CheckCircle2 className="size-5 text-primary" />
                      Attendance: 2 of 2 sessions
                    </p>
                  </div>
                </section>
                <section className="xl:col-span-2">
                  <h3 className="font-display text-2xl font-black">
                    Assignments due
                  </h3>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    {assignments.slice(0, 2).map((a) => (
                      <AssignmentCard key={a.id} assignment={a} compact />
                    ))}
                  </div>
                </section>
              </div>
            )}
            {tab === "Sessions" && (
              <div className="mt-7 grid gap-4 md:grid-cols-2">
                {sessions.map((session) => (
                  <ScheduleCard
                    key={session.id}
                    title={session.title}
                    date={formatSessionDate(session, item.timezone)}
                    time={
                      formatSessionTime(session, item.timezone) +
                      " ? " +
                      item.timezone
                    }
                    status={session.status}
                  />
                ))}
              </div>
            )}
            {tab === "Class outline" && (
              <div className="mt-7 grid gap-3">
                {item.outline.map((week) => (
                  <article
                    className="rounded-xl border border-border bg-white p-5"
                    key={week.week}
                  >
                    <p className="text-xs font-black uppercase text-primary">
                      {week.week}
                    </p>
                    <h3 className="mt-2 font-display text-xl font-black">
                      {week.title}
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {week.topics.join(" · ")}
                    </p>
                  </article>
                ))}
              </div>
            )}
            {tab === "Resources" && (
              <div className="mt-7 grid gap-4 md:grid-cols-2">
                {resources.map((r) => (
                  <ResourceCard key={r.id} resource={r} />
                ))}
              </div>
            )}
            {tab === "Assignments" && (
              <div className="mt-7 grid gap-4 md:grid-cols-2">
                {assignments.map((a) => (
                  <AssignmentCard key={a.id} assignment={a} />
                ))}
              </div>
            )}
            {![
              "Overview",
              "Sessions",
              "Class outline",
              "Resources",
              "Assignments",
            ].includes(tab) && (
              <section className="mt-7 rounded-2xl border border-border bg-white p-8">
                <span className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary">
                  <UserRound className="size-5" />
                </span>
                <h3 className="mt-5 font-display text-xl font-black">
                  {tab} is ready
                </h3>
                <p className="mt-2 text-sm font-medium text-muted-foreground">
                  This part of your classroom is not available yet. Please
                  contact your instructor if you need help.
                </p>
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
