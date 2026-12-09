import type { GoalCategory, GoalStatus, GoalTimeframe } from '../types';

export interface TimeframeOption {
  value: GoalTimeframe;
  label: string;
  desc: string;
  color: string;
  icon: string;
}

export const GOAL_TIMEFRAMES: TimeframeOption[] = [
  { value: 'Weekly', label: 'Weekly', desc: '7-day sprint goals', color: 'bg-cyan-500/15 text-cyan-600 border-cyan-500/30', icon: 'W' },
  { value: 'Monthly', label: 'Monthly', desc: '30-day milestones', color: 'bg-blue-500/15 text-blue-600 border-blue-500/30', icon: 'M' },
  { value: 'Quarterly', label: 'Quarterly', desc: '90-day objectives', color: 'bg-violet-500/15 text-violet-600 border-violet-500/30', icon: 'Q' },
  { value: 'Yearly', label: 'Yearly', desc: 'Annual vision', color: 'bg-amber-500/15 text-amber-600 border-amber-500/30', icon: 'Y' },
  { value: 'Custom', label: 'Custom', desc: 'Flexible timeline', color: 'bg-slate-500/15 text-slate-600 border-slate-500/30', icon: 'C' },
];

export const TIMEFRAME_COLORS: Record<string, string> = {
  Weekly: 'bg-cyan-500/15 text-cyan-600 border-cyan-500/30',
  Monthly: 'bg-blue-500/15 text-blue-600 border-blue-500/30',
  Quarterly: 'bg-violet-500/15 text-violet-600 border-violet-500/30',
  Yearly: 'bg-amber-500/15 text-amber-600 border-amber-500/30',
  Custom: 'bg-slate-500/15 text-slate-600 border-slate-500/30',
};

export const GOAL_STATUS_COLORS: Record<string, string> = {
  'Not Started': 'bg-slate-100 text-slate-600 border-slate-300',
  'In Progress': 'bg-blue-500/15 text-blue-600 border-blue-500/30',
  'On Track': 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30',
  'At Risk': 'bg-amber-500/15 text-amber-600 border-amber-500/30',
  Behind: 'bg-rose-500/15 text-rose-600 border-rose-500/30',
  Completed: 'bg-indigo-500/15 text-indigo-600 border-indigo-500/30',
  Closed: 'bg-slate-200 text-slate-500 border-slate-300',
};

export const GOAL_STATUSES: GoalStatus[] = [
  'Not Started',
  'In Progress',
  'On Track',
  'At Risk',
  'Behind',
  'Completed',
  'Closed',
];

export const GOAL_CATEGORIES: GoalCategory[] = [
  'Company',
  'Team',
  'Individual',
];
