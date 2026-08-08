import { lazy, Suspense, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  FileCode2,
  Github,
  Loader2,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { Link } from "react-router";
import { useAuth } from "@/hooks/use-auth";
import { Brand } from "@/components/Brand";

// three.js is heavy — load the reactor only when the hero needs it.
const ArcReactor = lazy(() => import("@/components/ArcReactor"));

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: "easeOut" as const },
  },
};

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12 } },
};

function PrimaryCta({ children, to }: { children: ReactNode; to: string }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-2 border-2 border-foreground bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-hard transition-transform duration-150 hover:-translate-y-0.5 hover:bg-primary active:translate-y-0 active:shadow-none"
    >
      {children}
      <ArrowRight className="size-4" />
    </Link>
  );
}

function GhostCta({ children, to }: { children: ReactNode; to: string }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-2 border-2 border-foreground/20 bg-background px-5 py-3 text-sm font-semibold text-foreground shadow-hard-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-foreground hover:bg-accent active:translate-y-0 active:shadow-none"
    >
      {children}
    </Link>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="mb-3 flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-primary">
      <span className="inline-block size-2 bg-primary" />
      {children}
    </p>
  );
}

function ReactorPanel() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay: 0.35, ease: "easeOut" }}
    >
      <Suspense
        fallback={
          <div className="flex aspect-square flex-col items-center justify-center gap-3 border-2 border-foreground bg-[#0c0e0d] shadow-hard-lg">
            <Loader2 className="size-5 animate-spin text-primary" />
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              charging core
            </span>
          </div>
        }
      >
        <ArcReactor />
      </Suspense>
    </motion.div>
  );
}

export default function Landing() {
  const { isLoading, isAuthenticated } = useAuth();
  const dashHref = isAuthenticated ? "/dashboard" : "/auth";

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <header className="sticky top-0 z-50 border-b-2 border-foreground/10 bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-8">
          <Brand />
          <nav className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex">
            <a href="#how" className="transition-colors hover:text-foreground">
              How it works
            </a>
            <a href="#reads" className="transition-colors hover:text-foreground">
              What it reads
            </a>
            <a href="#clients" className="transition-colors hover:text-foreground">
              For clients
            </a>
          </nav>
          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 border-2 border-foreground bg-primary px-4 py-2 text-sm font-bold text-primary-foreground shadow-hard-sm transition-all hover:-translate-y-0.5 active:translate-y-0"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/auth"
                  className="hidden border-2 border-foreground/20 px-4 py-2 text-sm font-semibold transition-colors hover:border-foreground hover:bg-accent sm:inline-flex"
                >
                  Sign in
                </Link>
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 border-2 border-foreground bg-primary px-4 py-2 text-sm font-bold text-primary-foreground shadow-hard-sm transition-all hover:-translate-y-0.5 active:translate-y-0"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b-2 border-foreground/10">
        <div className="pointer-events-none absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_50%_0%,black_25%,transparent_75%)]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_60%_50%_at_50%_-10%,oklch(0.84_0.18_150/0.14),transparent)]" />
        <div className="relative mx-auto grid w-full max-w-6xl gap-14 px-4 py-20 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-28">
          <motion.div variants={stagger} initial="hidden" animate="show">
            <motion.div
              variants={fadeUp}
              className="inline-flex items-center gap-2 border-2 border-foreground/20 bg-secondary px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
            >
              <span className="size-1.5 bg-primary" />
              GitHub activity, explained automatically
            </motion.div>
            <motion.h1
              variants={fadeUp}
              className="mt-6 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl"
            >
              Your team's GitHub activity,{" "}
              <span className="text-primary">in plain English</span>.
            </motion.h1>
            <motion.p
              variants={fadeUp}
              className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg"
            >
              Dev Transparency AI watches every commit, pull request, and file
              change — then distills the raw noise into an always-current
              picture of what's actually happening. Clients and founders see
              progress without ever asking a developer for a status update.
            </motion.p>
            <motion.div
              variants={fadeUp}
              className="mt-8 flex flex-wrap items-center gap-3"
            >
              <PrimaryCta to={dashHref}>
                {isAuthenticated ? "Open your dashboard" : "See it in action"}
              </PrimaryCta>
              <GhostCta to="/auth">Sign in with email</GhostCta>
            </motion.div>
            <motion.p
              variants={fadeUp}
              className="mt-6 flex items-center gap-2 font-mono text-[11px] text-muted-foreground"
            >
              <Github className="size-3.5" />
              Reads real development activity — commits, PRs, file changes
            </motion.p>
          </motion.div>
          <ReactorPanel />
        </div>
      </section>

      {/* What it reads */}
      <section id="reads" className="border-b-2 border-foreground/10">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-center gap-x-10 gap-y-3 px-4 py-8 sm:px-8">
          {["Commit history", "Pull requests", "File changes", "Weekly digests"].map(
            (item, i) => (
              <span
                key={item}
                className="inline-flex items-center gap-3 font-mono text-xs uppercase tracking-wider text-muted-foreground"
              >
                {i > 0 && <span className="text-foreground/25">/</span>}
                {item}
              </span>
            ),
          )}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-b-2 border-foreground/10">
        <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-8 sm:py-24">
          <SectionLabel>How it works</SectionLabel>
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.5 }}
            className="max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl"
          >
            Code speaks in commits. Lucid listens, translates, and reports.
          </motion.h2>
          <motion.div
            variants={stagger}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-60px" }}
            className="mt-12 grid gap-5 md:grid-cols-3"
          >
            {[
              {
                n: "01",
                title: "Connect your repositories",
                body: "Sign in with GitHub and pick which repositories to watch. Real commits and pull requests are synced into your dashboard on demand — nothing to report, nothing to remember.",
              },
              {
                n: "02",
                title: "Models read the activity",
                body: "Structured features are built from real development data and run through independently trained models. Explanations are generated only after scoring is done — so the math and the words stay separable.",
              },
              {
                n: "03",
                title: "Plain-English updates",
                body: "Weekly digests and explained activity read like a colleague's summary, not a git log. Forward them to clients, stakeholders, or anyone who funds the work.",
              },
            ].map((step) => (
              <motion.div
                key={step.n}
                variants={fadeUp}
                className="border-2 border-foreground/15 bg-card p-6 shadow-hard-sm transition-colors hover:border-foreground/40"
              >
                <p className="font-mono text-xs font-bold text-primary">
                  /{step.n}
                </p>
                <h3 className="mt-4 text-lg font-bold tracking-tight">
                  {step.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  {step.body}
                </p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* For clients */}
      <section id="clients" className="border-b-2 border-foreground/10">
        <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-8 sm:py-24">
          <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.5 }}
            >
              <SectionLabel>Built for the people who pay for the code</SectionLabel>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                You don't need a status meeting. You need to see the work.
              </h2>
              <p className="mt-5 max-w-lg text-base leading-relaxed text-muted-foreground">
                Developers can read the code. Clients and founders can't — so
                they ask, wait, and worry. Dev Transparency AI closes that gap
                with a view into progress that is always current and always in
                words you can forward.
              </p>
              <div className="mt-8">
                <PrimaryCta to={dashHref}>
                  {isAuthenticated ? "Open your dashboard" : "Start for free"}
                </PrimaryCta>
              </div>
            </motion.div>
            <motion.div
              variants={stagger}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, margin: "-60px" }}
              className="grid gap-5 sm:grid-cols-2"
            >
              {[
                {
                  icon: FileCode2,
                  title: "Read the work, not the jargon",
                  body: "Every commit and pull request is explained in plain English, with the raw data visible underneath for anyone who wants to check the source.",
                },
                {
                  icon: Terminal,
                  title: "Forward-ready digests",
                  body: "Weekly summaries read like a colleague's update. Share them with stakeholders and board members as-is — no translation required.",
                },
                {
                  icon: ShieldCheck,
                  title: "Auditable by design",
                  body: "Models score, language models explain — never the other way around. Every output is traceable to the data that produced it.",
                },
                {
                  icon: Github,
                  title: "Rooted in real code",
                  body: "No status reports, no guesswork. Everything you see is derived from actual development activity in your repositories.",
                },
              ].map((f) => (
                <motion.div
                  key={f.title}
                  variants={fadeUp}
                  className="border-2 border-foreground/15 bg-card p-6 shadow-hard-sm"
                >
                  <span className="grid size-10 place-items-center border-2 border-foreground bg-primary text-primary-foreground">
                    <f.icon className="size-5" />
                  </span>
                  <h3 className="mt-4 text-base font-bold tracking-tight">
                    {f.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {f.body}
                  </p>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section>
        <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-8 sm:py-24">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.5 }}
            className="relative overflow-hidden border-2 border-foreground bg-primary px-6 py-14 text-primary-foreground shadow-hard-lg sm:px-14"
          >
            <div className="pointer-events-none absolute inset-0 bg-grid opacity-20" />
            <div className="relative">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-primary-foreground/70">
                devtransparency.ai
              </p>
              <h2 className="mt-3 max-w-2xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                See your progress, explained.
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-primary-foreground/80 sm:text-base">
                Sign in, connect your GitHub repositories, and get a
                plain-English read on your real activity — no status meetings,
                no manual reporting.
              </p>
              <div className="mt-8">
                <Link
                  to={dashHref}
                  className="inline-flex items-center gap-2 border-2 border-primary-foreground bg-primary-foreground px-5 py-3 text-sm font-bold text-primary shadow-hard-sm transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0"
                >
                  {isLoading ? "Loading…" : isAuthenticated ? "Open dashboard" : "Sign in"}
                  <ArrowRight className="size-4" />
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t-2 border-foreground/10">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-8">
          <Brand />
          <p className="font-mono text-[11px] text-muted-foreground">
            © {new Date().getFullYear()} Dev Transparency AI — progress you can read.
          </p>
        </div>
      </footer>
    </div>
  );
}
