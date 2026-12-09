import type { ReactNode } from 'react';
import {
  GOAL_CATEGORIES,
  GOAL_STATUSES,
  GOAL_TIMEFRAMES,
} from '../../constants/goalMeta';
import type { GoalCategory, GoalStatus, GoalTimeframe } from '../../types';

interface GoalFormFieldsProps {
  title: string;
  onTitleChange: (val: string) => void;
  objective: string;
  onObjectiveChange: (val: string) => void;
  category: GoalCategory;
  onCategoryChange: (val: GoalCategory) => void;
  status: string;
  onStatusChange: (val: string) => void;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  onPriorityChange: (val: 'Low' | 'Medium' | 'High' | 'Critical') => void;
  timeframe: GoalTimeframe;
  onTimeframeChange: (val: GoalTimeframe) => void;
  metric: string;
  onMetricChange: (val: string) => void;
  targetValue: number | '';
  onTargetValueChange: (val: number | '') => void;
  includeCompletedStatuses?: boolean;
  extraMeasurementSlot?: ReactNode;
}

const CREATE_ONLY_STATUSES: GoalStatus[] = [
  'Not Started',
  'In Progress',
  'On Track',
  'At Risk',
  'Behind',
];

export default function GoalFormFields({
  title,
  onTitleChange,
  objective,
  onObjectiveChange,
  category,
  onCategoryChange,
  status,
  onStatusChange,
  priority,
  onPriorityChange,
  timeframe,
  onTimeframeChange,
  metric,
  onMetricChange,
  targetValue,
  onTargetValueChange,
  includeCompletedStatuses = false,
  extraMeasurementSlot,
}: GoalFormFieldsProps) {
  const statusOptions = includeCompletedStatuses ? GOAL_STATUSES : CREATE_ONLY_STATUSES;

  return (
    <>
      <div className="card space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">
            Goal title *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            className="input-field w-full text-sm"
            placeholder="e.g., Reduce average onboarding cycle to under 7 days"
            autoFocus
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">
            Objective / narrative
          </label>
          <textarea
            value={objective}
            onChange={(e) => onObjectiveChange(e.target.value)}
            rows={3}
            className="input-field w-full text-sm"
            placeholder="Why does this goal matter and what does success look like?"
          />
        </div>
      </div>

      <div className="card grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1">
            Category / Alignment
          </label>
          <select
            value={category}
            onChange={(e) => onCategoryChange(e.target.value as GoalCategory)}
            className="input-field w-full text-sm"
          >
            {GOAL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'Company' ? 'Company (Strategic)' : c === 'Team' ? 'Team / Dept' : 'Individual / Personal'}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1">
            {includeCompletedStatuses ? 'Goal Status' : 'Initial Status'}
          </label>
          <select
            value={status}
            onChange={(e) => onStatusChange(e.target.value)}
            className="input-field w-full text-sm"
          >
            {statusOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-1">
            Priority
          </label>
          <select
            value={priority}
            onChange={(e) =>
              onPriorityChange(e.target.value as 'Low' | 'Medium' | 'High' | 'Critical')
            }
            className="input-field w-full text-sm"
          >
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Critical">Critical</option>
          </select>
        </div>
      </div>

      <div className="card">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
          Timeframe
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {GOAL_TIMEFRAMES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => onTimeframeChange(t.value)}
              className={`p-3 rounded-xl border text-left transition-all ${
                timeframe === t.value
                  ? `${t.color} ring-1 ring-primary/20`
                  : 'border-gray-200 text-slate-500 hover:text-slate-700 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded text-[10px] font-bold ${
                    timeframe === t.value ? 'bg-white/60' : 'bg-slate-100'
                  }`}
                >
                  {t.icon}
                </span>
                <span className="text-xs font-semibold">{t.label}</span>
              </div>
              <div className="text-[10px] opacity-80">{t.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
          Measurement
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Metric</div>
            <input
              type="text"
              value={metric}
              onChange={(e) => onMetricChange(e.target.value)}
              className="input-field w-full text-sm"
              placeholder="e.g., Avg onboarding days, Revenue, NPS score"
            />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">
              Target Value
            </div>
            <input
              type="number"
              min={0}
              value={targetValue}
              onChange={(e) =>
                onTargetValueChange(e.target.value === '' ? '' : Number(e.target.value))
              }
              className="input-field w-full text-sm"
              placeholder="e.g., 7"
            />
          </div>
        </div>
        {extraMeasurementSlot}
        {metric && targetValue !== '' && (
          <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-gray-200/70">
            <div className="text-xs text-slate-500">Goal preview</div>
            <div className="text-sm text-slate-700 mt-1">
              Achieve <span className="font-semibold text-primary">{metric}</span> ={' '}
              <span className="font-semibold text-primary">{targetValue}</span> within{' '}
              <span className="font-semibold">{timeframe.toLowerCase()}</span> timeframe
            </div>
          </div>
        )}
      </div>
    </>
  );
}
