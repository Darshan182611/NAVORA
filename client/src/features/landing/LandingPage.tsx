import {
  ArrowRight,
  CheckCircle2,
  Compass,
  CreditCard,
  Database,
  GitBranch,
  Lock,
  Menu,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  UserCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

export function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#060a16] text-slate-100 relative overflow-x-hidden">
      {/* Animated Atmospheric Background Gradients */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="animate-navora-drift absolute -top-40 -left-32 w-[560px] h-[560px] rounded-full bg-[#4f46e5]/20 blur-[130px]" />
        <div className="animate-navora-drift absolute top-24 right-[-120px] w-[520px] h-[520px] rounded-full bg-[#7c3aed]/15 blur-[130px]" />
        <div className="animate-navora-drift absolute bottom-[-160px] left-1/3 w-[540px] h-[540px] rounded-full bg-[#14b8a6]/15 blur-[140px]" />
      </div>

      {/* 1. Glassmorphism Navbar */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-[#060a16]/75 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 focus:outline-none focus:ring-2 focus:ring-teal-400/50 rounded-lg">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-400/20 to-indigo-500/20 border border-teal-400/40 flex items-center justify-center">
              <Compass className="w-4 h-4 text-teal-300" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-wider text-white block leading-none">
                NAVORA
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Navigate by Intent
              </span>
            </div>
          </Link>

          <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-7 text-sm text-slate-300">
            <a href="#how-it-works" className="hover:text-teal-300 transition-colors">
              How It Works
            </a>
            <a href="#use-cases" className="hover:text-teal-300 transition-colors">
              Use Cases
            </a>
            <a href="#security" className="hover:text-teal-300 transition-colors">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-teal-500 hover:bg-teal-400 active:scale-[0.99] text-slate-950 transition-all shadow-teal-glow"
            >
              Open Console
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg text-slate-300 hover:bg-white/10"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#060a16]/95 px-4 py-4 space-y-3">
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm text-slate-200 hover:text-teal-300 py-1"
            >
              How It Works
            </a>
            <a
              href="#use-cases"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm text-slate-200 hover:text-teal-300 py-1"
            >
              Use Cases
            </a>
            <a
              href="#security"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm text-slate-200 hover:text-teal-300 py-1"
            >
              Security
            </a>
            <Link
              to="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-lg text-sm font-semibold bg-teal-500 text-slate-950"
            >
              Open Console
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
      </header>

      <main className="relative z-10">
        {/* 2. Immersive Hero Section + Prominent Conditional Workflow Visualization */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-20 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-cyan-300">
                <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                <span>Intent-Driven Operations Control Plane</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.08]">
                Navigate by{' '}
                <span className="bg-gradient-to-r from-teal-300 via-cyan-300 to-indigo-400 bg-clip-text text-transparent">
                  Intent.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
                Replace fragmented menus and manual filters with natural language. NAVORA translates user intent into schema-validated, allowlisted workflows—enforcing RBAC, conditional two-person approval, and database verification before reporting success.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold bg-teal-500 hover:bg-teal-400 active:scale-[0.99] text-slate-950 transition-all shadow-teal-glow"
                >
                  Launch Operations Console
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 transition-colors"
                >
                  Explore Architecture
                </a>
              </div>
            </div>

            {/* Centerpiece: Animated Glassmorphism Workflow Visualization with Conditional Branch */}
            <div className="lg:col-span-7">
              <div className="animate-navora-float relative rounded-2xl bg-slate-900/65 backdrop-blur-xl border border-white/15 p-5 sm:p-6 shadow-2xl">
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                  <div className="flex items-center gap-2 text-xs font-mono text-cyan-300">
                    <Terminal className="w-4 h-4 text-teal-400" />
                    <span>WORKFLOW PIPELINE · CONDITIONAL GOVERNANCE</span>
                  </div>
                  <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-300 border border-teal-400/30">
                    7 Allowlisted Actions
                  </span>
                </div>

                {/* Stage 1-3 Core Intake */}
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl bg-[#060a16]/80 border border-indigo-400/30 p-3.5">
                    <span className="text-[10px] font-mono uppercase text-indigo-300">
                      01 · Intent
                    </span>
                    <p className="text-xs font-semibold text-white mt-1">
                      Natural-Language Prompt
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 mt-1 truncate">
                      “Retry TXN-1042”
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#060a16]/80 border border-cyan-400/30 p-3.5">
                    <span className="text-[10px] font-mono uppercase text-cyan-300">
                      02 · Validate
                    </span>
                    <p className="text-xs font-semibold text-white mt-1">
                      Strict Zod + Allowlist
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      No arbitrary queries or code
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#060a16]/80 border border-teal-400/30 p-3.5">
                    <span className="text-[10px] font-mono uppercase text-teal-300">
                      03 · Authorize
                    </span>
                    <p className="text-xs font-semibold text-white mt-1">
                      Server-Side RBAC
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Viewer · Support · Admin
                    </p>
                  </div>
                </div>

                {/* Animated Connecting Lines */}
                <div className="my-3 flex justify-center" aria-hidden="true">
                  <svg className="w-full max-w-md h-8" viewBox="0 0 400 32" fill="none">
                    <path
                      d="M200 2 L200 14 L95 14 L95 30"
                      stroke="#14b8a6"
                      strokeWidth="2"
                      className="animate-navora-flow"
                    />
                    <path
                      d="M200 2 L200 14 L305 14 L305 30"
                      stroke="#a78bfa"
                      strokeWidth="2"
                      className="animate-navora-flow"
                    />
                    <circle cx="200" cy="4" r="3.5" fill="#22d3ee" />
                  </svg>
                </div>

                {/* Conditional Branch: Read-Only vs Protected Write */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-teal-500/10 border border-teal-400/30 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono font-semibold text-teal-300">
                        READ-ONLY PATH
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-200">
                        Direct Execution
                      </span>
                    </div>
                    <p className="text-xs text-slate-200">
                      Product comparisons &amp; payment investigations run immediately after RBAC validation.
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono text-teal-300 pt-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Execute → Verify DB → Audit</span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-purple-500/10 border border-purple-400/35 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono font-semibold text-purple-300">
                        PROTECTED BRANCH (CONDITIONAL)
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200">
                        Two-Person Rule
                      </span>
                    </div>
                    <p className="text-xs text-slate-200">
                      State-changing actions pause in <code className="font-mono text-amber-200">AWAITING_APPROVAL</code> until a different Admin approves.
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono text-purple-200 pt-1">
                      <GitBranch className="w-3.5 h-3.5" />
                      <span>Approve → Fenced Retry → Verify</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Four-Step How It Works */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 border-t border-white/10">
          <div className="max-w-2xl mb-10">
            <span className="text-xs font-mono uppercase tracking-wider text-teal-400">
              How It Works
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white mt-2">
              Deterministic execution behind natural language
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                step: '01',
                title: 'Intent Interpretation',
                desc: 'Translates natural language into a structured proposal using strict JSON schemas, requesting clarification when required fields are missing.',
              },
              {
                step: '02',
                title: 'Allowlist & RBAC',
                desc: 'Validates every parameter with Zod and verifies the authenticated user role against server-side permissions before planning.',
              },
              {
                step: '03',
                title: 'Conditional Approval',
                desc: 'Read-only workflows execute on confirmation; protected actions require an independent Admin under the strict Two-Person Rule.',
              },
              {
                step: '04',
                title: 'Verify & Audit',
                desc: 'Fenced step leases and operation keys prevent duplicates, while independent DB verification confirms outcomes before COMPLETED.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-xl bg-slate-900/55 backdrop-blur-md border border-white/10 p-5 space-y-2.5 hover:border-teal-400/40 transition-colors"
              >
                <span className="text-xs font-mono font-semibold text-cyan-300">
                  STEP {item.step}
                </span>
                <h3 className="text-base font-semibold text-white">{item.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Three Use-Case Sections */}
        <section id="use-cases" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 border-t border-white/10">
          <div className="max-w-2xl mb-10">
            <span className="text-xs font-mono uppercase tracking-wider text-cyan-400">
              MVP Operations Workflows
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white mt-2">
              Three end-to-end workflows built on seeded demo data
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-2xl bg-slate-900/60 backdrop-blur-md border border-white/10 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <Smartphone className="w-5 h-5 text-teal-400" />
                <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30">
                  READ_ONLY
                </span>
              </div>
              <h3 className="text-lg font-semibold text-white">Product Comparison</h3>
              <p className="text-xs font-mono text-slate-300 bg-[#060a16]/80 border border-white/10 rounded-lg p-3">
                “Compare three smartphones under ₹30,000 based on price, battery and camera.”
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                Queries the seeded INR catalog, compares specifications side by side, verifies budget bounds, and highlights top performers.
              </p>
            </div>

            <div className="rounded-2xl bg-slate-900/60 backdrop-blur-md border border-white/10 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <CreditCard className="w-5 h-5 text-cyan-400" />
                <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  READ_ONLY · IST
                </span>
              </div>
              <h3 className="text-lg font-semibold text-white">Payment Investigation</h3>
              <p className="text-xs font-mono text-slate-300 bg-[#060a16]/80 border border-white/10 rounded-lg p-3">
                “Find failed payments from today and show the three most common reasons.”
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                Resolves <code className="font-mono text-cyan-300">Asia/Kolkata</code> date ranges into half-open UTC intervals and aggregates failure codes from demo transactions.
              </p>
            </div>

            <div className="rounded-2xl bg-slate-900/60 backdrop-blur-md border border-purple-400/25 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <ShieldCheck className="w-5 h-5 text-purple-300" />
                <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  SIMULATED DEMO DATA
                </span>
              </div>
              <h3 className="text-lg font-semibold text-white">Protected Simulated Retry</h3>
              <p className="text-xs font-mono text-slate-300 bg-[#060a16]/80 border border-white/10 rounded-lg p-3">
                “Retry transaction TXN-1042.”
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                Checks eligibility on simulated demo records (no real payment gateways), enforces Two-Person Admin approval, executes once, and reports payment outcome separately from workflow status.
              </p>
            </div>
          </div>
        </section>

        {/* 5. Security & Human Approval */}
        <section id="security" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 border-t border-white/10">
          <div className="max-w-2xl mb-10">
            <span className="text-xs font-mono uppercase tracking-wider text-indigo-300">
              Security &amp; Governance
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white mt-2">
              AI proposes. Backend policy enforces.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-xl bg-slate-900/55 border border-white/10 p-5 flex items-start gap-3.5">
              <Lock className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">Allowlisted 7-Action Registry</h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  The AI model never executes code or database queries. Every step must match one of seven registered backend actions and pass strict Zod validation.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/55 border border-white/10 p-5 flex items-start gap-3.5">
              <UserCheck className="w-5 h-5 text-purple-300 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">Strict Two-Person Approval</h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Protected simulated retries require approval by a different Admin (<code className="font-mono text-purple-200">approverId !== requestedBy</code>), enforced atomically on the server.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/55 border border-white/10 p-5 flex items-start gap-3.5">
              <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">httpOnly JWT &amp; Double-Submit CSRF</h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Sessions use httpOnly cookies with HS256 issuer/audience pinning, fresh MongoDB role/status checks, and timing-safe CSRF validation on mutations.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/55 border border-white/10 p-5 flex items-start gap-3.5">
              <Database className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">Verified Outcomes &amp; Durable Audit</h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Fenced step leases, operation-key idempotency, post-execution DB verification, and fail-closed durable audit intents protect every state transition.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Final CTA & Footer */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
          <div className="rounded-2xl bg-gradient-to-r from-indigo-500/15 via-slate-900/80 to-teal-500/15 border border-white/15 p-8 sm:p-10 text-center space-y-5 backdrop-blur-md">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Ready to Navigate by Intent?
            </h2>
            <p className="text-sm text-slate-300 max-w-xl mx-auto">
              Sign in with a local demo account to test Product Comparison, Payment Investigation, and Two-Person Approval in the Operations Console.
            </p>
            <div>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold bg-teal-500 hover:bg-teal-400 active:scale-[0.99] text-slate-950 transition-all shadow-teal-glow"
              >
                Open Operations Console
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/10 py-6 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>NAVORA — Navigate by Intent</span>
          <span>Simulated Operations Platform · No Real Payment Gateways</span>
        </div>
      </footer>
    </div>
  );
}
