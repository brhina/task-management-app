import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Clock, ArrowRight } from 'lucide-react';
import type { ReportProjectHealth, ReportTimeData } from './types';

interface ProjectHealthAndDepsProps {
  projectHealth: ReportProjectHealth[];
  timeReport: ReportTimeData | null;
  loading?: boolean;
}

export const ProjectHealthAndDeps: React.FC<ProjectHealthAndDepsProps> = ({
  projectHealth,
  timeReport,
}) => {
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      {/* Project Health */}
      <div className="card p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-500" />
              Project Health Risk Index
            </h3>
            <Link
              to="/settings/workos"
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
            >
              Bottlenecks & Critical Path in WorkOS
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {projectHealth.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No projects monitored
            </div>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {projectHealth.map((p) => {
                const isHealthy = p.health === 'healthy';
                const isAtRisk = p.health === 'at_risk';
                const statusBg = isHealthy
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : isAtRisk
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200';

                return (
                  <div
                    key={p.projectId}
                    className="p-3 bg-gray-50 border border-gray-200/60 rounded-xl flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/projects/${p.projectId}`}
                        className="text-sm font-semibold text-slate-800 hover:text-primary truncate block"
                      >
                        {p.name}
                      </Link>
                      <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                        <span>{p.completionRate}% complete</span>
                        <span>•</span>
                        <span
                          className={
                            p.overdueTasks ? 'text-rose-500 font-semibold' : ''
                          }
                        >
                          {p.overdueTasks} overdue
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 h-1.5 rounded-full mt-2 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isHealthy
                              ? 'bg-emerald-500'
                              : isAtRisk
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                          }`}
                          style={{ width: `${Math.min(100, p.completionRate)}%` }}
                        />
                      </div>
                    </div>

                    <div
                      className={`px-2.5 py-1 rounded-lg border text-xs font-bold capitalize ${statusBg}`}
                    >
                      Score: {p.healthScore}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Time Tracking Overview */}
      <div className="card p-5 flex flex-col justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-amber-500" />
            Time Tracking & Billability
          </h3>

          {!timeReport ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No time tracking data logged
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-amber-50/60 border border-amber-200/60 rounded-xl p-4">
                <div className="text-2xl font-bold text-slate-800 tabular-nums mb-1">
                  {Math.round((timeReport.totalHours || 0) * 10) / 10} hrs
                </div>
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Total Logged Time
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                  <div className="text-lg font-bold text-emerald-700 tabular-nums">
                    {Math.round((timeReport.billableHours || 0) * 10) / 10}h
                  </div>
                  <div className="text-[10px] uppercase font-semibold text-slate-500">
                    Billable
                  </div>
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
                  <div className="text-lg font-bold text-slate-600 tabular-nums">
                    {Math.round((timeReport.nonBillableHours || 0) * 10) / 10}h
                  </div>
                  <div className="text-[10px] uppercase font-semibold text-slate-500">
                    Non-Billable
                  </div>
                </div>
              </div>

              {timeReport.totalHours ? (
                <div className="pt-2">
                  <div className="flex justify-between text-xs text-slate-500 font-semibold mb-1">
                    <span>Billable Ratio</span>
                    <span>
                      {Math.round(
                        ((timeReport.billableHours || 0) /
                          timeReport.totalHours) *
                          100,
                      )}
                      %
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-500 h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.round(
                          ((timeReport.billableHours || 0) /
                            timeReport.totalHours) *
                            100,
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProjectHealthAndDeps;
