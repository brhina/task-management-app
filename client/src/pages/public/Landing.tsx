import { useState } from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../../components/layouts/PublicLayout';
import {
  Zap,
  Target,
  BarChart3,
  Clock,
  CheckCircle2,
  ArrowRight,
  GitBranch,
  Layers,
  CalendarClock,
  Sliders,
} from 'lucide-react';

function Landing() {
  const [activeTab, setActiveTab] = useState<'cockpit' | 'delivery' | 'workos'>('cockpit');

  const coreModules = [
    {
      icon: <CalendarClock className="w-6 h-6 text-indigo-600" />,
      title: 'Personal Focus & Schedule',
      description:
        'Triage overdue tasks, track due-today deliverables, and visualize your upcoming 7-day execution timeline across every project.',
    },
    {
      icon: <Layers className="w-6 h-6 text-sky-600" />,
      title: 'Unified Project Workspaces',
      description:
        'Connect project overview KPIs, Kanban boards, sprint backlogs, milestones, and Gantt dependency graphs in one place.',
    },
    {
      icon: <Target className="w-6 h-6 text-emerald-600" />,
      title: 'OKR Strategy Alignment',
      description:
        'Link measurable Key Results directly to active projects and tasks with hierarchical alignment tracking and check-ins.',
    },
    {
      icon: <GitBranch className="w-6 h-6 text-purple-600" />,
      title: 'Dependency & Risk Engine',
      description:
        'Detect circular dependencies automatically, highlight bottleneck prerequisites by title, and monitor schedule health.',
    },
    {
      icon: <Sliders className="w-6 h-6 text-amber-600" />,
      title: 'WorkOS & Live Automations',
      description:
        'Score operational priority across org, project, or individual scopes and automate notifications, tags, and follow-up tasks.',
    },
    {
      icon: <BarChart3 className="w-6 h-6 text-rose-600" />,
      title: 'Agile Reports & Excel Exports',
      description:
        'Monitor sprint velocity, burndown, cumulative flow, and team workload heatmaps with filtered Excel exports.',
    },
  ];

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden py-8 sm:py-12">
        <div className="max-w-4xl mx-auto text-center relative z-10 px-2 sm:px-4">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full border border-primary/25 bg-primary-light text-primary-hover text-xs font-semibold mb-4 shadow-sm">
            <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse" />
            <span>Cadence Project Command Platform</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
            One Workspace to Plan, Prioritize, and{' '}
            <span className="text-primary">
              Deliver Every Project
            </span>
          </h1>

          <p className="mt-3 text-sm sm:text-base text-slate-600 mb-5 max-w-2xl mx-auto leading-relaxed">
            Designed for Project Managers who need clarity across daily focus, sprint execution, dependencies, milestones, OKRs, and team capacity without cluttered enterprise noise.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center max-w-md mx-auto">
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary-hover text-white font-semibold text-sm px-6 py-3 rounded-xl shadow-md transition-all hover:shadow-lg group"
            >
              <Zap className="w-4 h-4 text-white/90" />
              <span>Open Workspace</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          <div className="mt-3 text-[11px] text-slate-500 flex items-center justify-center gap-4 flex-wrap">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              Sprints, Gantt & Milestones
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              Real-Time Notifications
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              Role-Based Access Control
            </span>
          </div>

          {/* Interactive Preview Card */}
          <div className="mt-8 bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 text-left relative shadow-xl max-w-3xl mx-auto">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pb-3 mb-4 border-b border-gray-200">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <span className="ml-1.5 text-xs font-mono text-slate-500">cadence://workspace</span>
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-gray-200 max-w-full overflow-x-auto">
                {(
                  [
                    { id: 'cockpit', label: 'Focus Cockpit', icon: CalendarClock },
                    { id: 'delivery', label: 'Project Delivery', icon: Layers },
                    { id: 'workos', label: 'WorkOS Rules', icon: Sliders },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      activeTab === id
                        ? 'bg-primary text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {activeTab === 'cockpit' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-left">
                <div className="bg-rose-50/60 border border-rose-200/80 p-3 rounded-xl space-y-2">
                  <div className="text-xs font-bold text-rose-700 flex items-center justify-between">
                    <span>Overdue Triage</span>
                    <span>2</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-rose-100 text-xs">
                    <div className="font-semibold text-slate-800">API Gateway Cutover</div>
                    <div className="text-[11px] text-rose-600 mt-1">Critical • Reschedule / Complete</div>
                  </div>
                </div>
                <div className="bg-amber-50/60 border border-amber-200/80 p-3 rounded-xl space-y-2">
                  <div className="text-xs font-bold text-amber-800 flex items-center justify-between">
                    <span>Due Today</span>
                    <span>3</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-amber-100 text-xs">
                    <div className="font-semibold text-slate-800">Sprint Review Prep</div>
                    <div className="text-[11px] text-amber-700 mt-1">High • 4h est • 80% complete</div>
                  </div>
                </div>
                <div className="bg-indigo-50/60 border border-indigo-200/80 p-3 rounded-xl space-y-2">
                  <div className="text-xs font-bold text-indigo-800 flex items-center justify-between">
                    <span>Upcoming 7 Days</span>
                    <span>6</span>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-indigo-100 text-xs">
                    <div className="font-semibold text-slate-800">Release Candidate QA</div>
                    <div className="text-[11px] text-indigo-700 mt-1">Milestone target • Thu</div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'delivery' && (
              <div className="bg-slate-50 border border-gray-200 rounded-xl p-4 space-y-3">
                <div className="flex justify-between items-center border-b border-gray-200 pb-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Q3 Platform Rollout — Hub Overview
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                    On Track • 76%
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between font-medium text-slate-700">
                    <span>Active Sprint Velocity & Milestones</span>
                    <span className="text-slate-500">Zero dependency cycles</span>
                  </div>
                  <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden">
                    <div className="bg-primary h-full w-3/4 rounded-full" />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'workos' && (
              <div className="bg-slate-50 border border-gray-200 rounded-xl p-4 space-y-2.5">
                <div className="flex justify-between items-center border-b border-gray-200 pb-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Active Automation Rules
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-bold">
                    Live Execution
                  </span>
                </div>
                <div className="flex items-center justify-between bg-white p-2.5 rounded-lg border border-gray-200 text-xs">
                  <span className="font-medium text-slate-800">
                    When task completed → Notify owner & spawn QA review task
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold text-[10px]">
                    Enabled
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="py-10 bg-slate-50/70 border-y border-gray-200">
        <div className="max-w-5xl mx-auto px-4">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-slate-900">Built Around Project Management Workflows</h2>
            <p className="text-sm text-slate-500 mt-1">
              Every module works together with streamlined Admin and Member workflows and live WebSocket updates.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {coreModules.map((mod) => (
              <div
                key={mod.title}
                className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all"
              >
                <div className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center mb-3.5">
                  {mod.icon}
                </div>
                <h3 className="text-base font-bold text-slate-900 mb-1.5">{mod.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{mod.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-6 text-center text-xs text-slate-500">
        <div className="flex items-center justify-center gap-4">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-primary" /> Cadence Project Command
          </span>
          <span>•</span>
          <Link to="/login" className="text-primary font-semibold hover:underline">
            Sign In
          </Link>
        </div>
      </footer>
    </PublicLayout>
  );
}

export default Landing;
