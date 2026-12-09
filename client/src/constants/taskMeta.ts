import { TASK_STATUS } from './taskStatus';

export const PRIORITY_OPTIONS = [
  {
    value: 'Low',
    label: 'Low',
    color: 'bg-slate-500/15 text-slate-600 border-slate-300 hover:bg-slate-500/25',
  },
  {
    value: 'Medium',
    label: 'Medium',
    color: 'bg-blue-500/15 text-blue-600 border-blue-300 hover:bg-blue-500/25',
  },
  {
    value: 'High',
    label: 'High',
    color: 'bg-amber-500/15 text-amber-600 border-amber-300 hover:bg-amber-500/25',
  },
  {
    value: 'Critical',
    label: 'Critical',
    color: 'bg-rose-500/15 text-rose-600 border-rose-300 hover:bg-rose-500/25',
  },
] as const;

export const STATUS_FLOW = [
  { value: TASK_STATUS.PENDING, label: 'Pending' },
  { value: TASK_STATUS.IN_PROGRESS, label: 'In Progress' },
  { value: TASK_STATUS.IN_REVIEW, label: 'In Review' },
  { value: TASK_STATUS.COMPLETED, label: 'Completed' },
] as const;

export const DATE_PRESETS = [
  {
    label: 'Today',
    getValue: () => {
      const d = new Date();
      d.setHours(18, 0, 0, 0);
      return d.toISOString().slice(0, 16);
    },
  },
  {
    label: 'Tomorrow',
    getValue: () => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(18, 0, 0, 0);
      return d.toISOString().slice(0, 16);
    },
  },
  {
    label: 'This Week',
    getValue: () => {
      const d = new Date();
      const offset = 5 - d.getDay();
      d.setDate(d.getDate() + (offset >= 0 ? offset : offset + 7));
      d.setHours(18, 0, 0, 0);
      return d.toISOString().slice(0, 16);
    },
  },
  {
    label: 'Next Week',
    getValue: () => {
      const d = new Date();
      d.setDate(d.getDate() + 7);
      d.setHours(18, 0, 0, 0);
      return d.toISOString().slice(0, 16);
    },
  },
  {
    label: 'In 2 Weeks',
    getValue: () => {
      const d = new Date();
      d.setDate(d.getDate() + 14);
      d.setHours(18, 0, 0, 0);
      return d.toISOString().slice(0, 16);
    },
  },
];
