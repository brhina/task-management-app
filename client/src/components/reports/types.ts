export interface ReportSummary {
  totalTasks: number;
  totalProjects: number;
  totalGoals: number;
  totalMembers: number;
  tasksByStatus: {
    pending: number;
    inProgress: number;
    inReview: number;
    completed: number;
  };
  overdueTasks: number;
  completionRate: number;
}

export interface ReportTrendSeriesPoint {
  date: string;
  created: number;
  completed: number;
}

export interface ReportTrendsData {
  series?: ReportTrendSeriesPoint[];
  productivity?: {
    estimatedDaysToClear?: number | string;
    avgCompletedPerDay?: number;
    avgCompletionsLast7Days?: number;
  };
}

export interface ReportSprint {
  sprintId: string;
  name: string;
  status: string;
  velocityHours?: number;
  plannedHours?: number;
  startDate?: string;
  endDate?: string;
}

export interface ReportVelocityData {
  averageVelocityHours?: number;
  sprints?: ReportSprint[];
}

export interface ReportBurndownPoint {
  date: string;
  remaining: number;
  ideal: number;
}

export interface ReportBurndownData {
  burndown?: ReportBurndownPoint[];
}

export interface ReportCfdPoint {
  date: string;
  Pending?: number;
  'In Progress'?: number;
  'In Review'?: number;
  Completed?: number;
}

export interface ReportTeamMember {
  userId: string;
  name: string;
  completedThisWeek: number;
  completionRate: number;
  hoursLoggedThisWeek: number;
  workloadScore: number;
}

export interface ReportHeatmapCell {
  name: string;
  day: string;
  taskCount: number;
  effortHours: number;
}

export interface ReportProjectHealth {
  projectId: string;
  name: string;
  completionRate: number;
  overdueTasks: number;
  health: 'healthy' | 'at_risk' | 'critical' | string;
  healthScore: number;
}

export interface ReportTimeData {
  totalHours?: number;
  billableHours?: number;
  nonBillableHours?: number;
}

export interface ChartTooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
  fill?: string;
}

export interface ChartTooltipProps {
  active?: boolean;
  payload?: ChartTooltipEntry[];
  label?: string;
}
