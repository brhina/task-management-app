import { useState, useEffect, useContext, useCallback } from 'react';
import {
  TrendingUp,
  Target,
  Users,
  FileSpreadsheet,
  Layers,
  RefreshCw,
  Download,
} from 'lucide-react';
import { UserContext } from '../../context/UserContext';
import { apiPaths } from '../../utils/apiPaths';
import axios, { getApiErrorMessage } from '../../utils/axios';
import PageShell from '../../components/common/PageShell';
import NavTabs from '../../components/common/NavTabs';

import TrendsAnalytics from '../../components/reports/TrendsAnalytics';
import SprintAgileCharts from '../../components/reports/SprintAgileCharts';
import TeamPerformanceSection from '../../components/reports/TeamPerformanceSection';
import ProjectHealthAndDeps from '../../components/reports/ProjectHealthAndDeps';
import ExcelExportsSection from '../../components/reports/ExcelExportsSection';
import type {
  ReportSummary,
  ReportTrendsData,
  ReportBurndownData,
  ReportCfdPoint,
  ReportTeamMember,
  ReportHeatmapCell,
  ReportProjectHealth,
  ReportTimeData,
  ReportSprint,
} from '../../components/reports/types';

type TabType = 'all' | 'trends' | 'sprints' | 'team' | 'exports';

const Reports = () => {
  const { user, isAdmin } = useContext(UserContext);
  const [activeTab, setActiveTab] = useState<TabType>('all');
  const [loading, setLoading] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Data states
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [trends, setTrends] = useState<ReportTrendsData | null>(null);
  const [teamPerf, setTeamPerf] = useState<ReportTeamMember[]>([]);
  const [cfd, setCfd] = useState<ReportCfdPoint[]>([]);
  const [projectHealth, setProjectHealth] = useState<ReportProjectHealth[]>([]);
  const [heatmap, setHeatmap] = useState<ReportHeatmapCell[]>([]);
  const [burndown, setBurndown] = useState<ReportBurndownData | null>(null);
  const [sprints, setSprints] = useState<ReportSprint[]>([]);
  const [selectedSprint, setSelectedSprint] = useState('');
  const [timeReport, setTimeReport] = useState<ReportTimeData | null>(null);

  // Export filters
  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: '',
  });
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const loadBurndown = useCallback(async (sprintId: string) => {
    try {
      const res = await axios.get(`${apiPaths.REPORTS.BURNDOWN}?sprintId=${sprintId}`);
      setBurndown(res.data?.data ?? null);
    } catch {
      setBurndown(null);
    }
  }, []);

  const fetchAll = useCallback(async () => {
    try {
      setSummaryLoading(true);
      const [
        summaryRes,
        trendsRes,
        teamRes,
        velocityRes,
        cfdRes,
        healthRes,
        heatRes,
        timeRes,
      ] = await Promise.all([
        axios.get(apiPaths.REPORTS.SUMMARY),
        axios.get(`${apiPaths.REPORTS.TRENDS}?days=30`),
        axios.get(apiPaths.REPORTS.TEAM_PERFORMANCE),
        axios.get(apiPaths.REPORTS.SPRINT_VELOCITY),
        axios.get(`${apiPaths.REPORTS.CUMULATIVE_FLOW}?days=30`),
        axios.get(apiPaths.REPORTS.PROJECT_HEALTH),
        axios.get(apiPaths.REPORTS.WORKLOAD_HEATMAP),
        axios.get(apiPaths.TIME_ENTRIES.REPORT).catch(() => null),
      ]);

      setSummary(summaryRes.data);
      setTrends(trendsRes.data?.data ?? null);
      setTeamPerf(teamRes.data?.data || []);
      const fetchedSprints: ReportSprint[] = velocityRes.data?.data?.sprints || [];
      setSprints(fetchedSprints);
      setCfd(cfdRes.data?.data?.series || []);
      setProjectHealth(healthRes.data?.data || []);
      setHeatmap(heatRes.data?.data || []);
      setTimeReport(timeRes?.data?.data || null);

      const activeSprint = fetchedSprints.find((s) => s.status === 'Active');
      if (activeSprint) {
        setSelectedSprint(activeSprint.sprintId);
        await loadBurndown(activeSprint.sprintId);
      }
    } catch (err) {
      console.error('Error fetching analytics:', err);
      setError('Failed to load reports data. Please try again.');
    } finally {
      setSummaryLoading(false);
    }
  }, [loadBurndown]);

  useEffect(() => {
    if (!user || !isAdmin) return;
    fetchAll();
  }, [user, isAdmin, fetchAll]);

  const downloadReport = async (reportType: string) => {
    if (!isAdmin) {
      setError('Admin permission required to export reports.');
      return;
    }
    setLoading(true);
    setMessage('');
    setError('');

    try {
      let url: string;
      let filename: string;

      const params = new URLSearchParams();
      if (dateRange.startDate) params.append('startDate', dateRange.startDate);
      if (dateRange.endDate) params.append('endDate', dateRange.endDate);
      if (statusFilter) params.append('status', statusFilter);
      if (priorityFilter) params.append('priority', priorityFilter);

      const queryString = params.toString();
      const suffix = queryString ? `?${queryString}` : '';

      switch (reportType) {
        case 'tasks':
          url = `${apiPaths.REPORTS.Export_TASKS_REPORT}${suffix}`;
          filename = 'tasks_report.xlsx';
          break;
        case 'users':
          url = `${apiPaths.REPORTS.Export_USERS_REPORT}${suffix}`;
          filename = 'users_report.xlsx';
          break;
        case 'projects':
          url = `${apiPaths.REPORTS.Export_PROJECTS_REPORT}${suffix}`;
          filename = 'projects_report.xlsx';
          break;
        case 'goals':
          url = `${apiPaths.REPORTS.Export_GOALS_REPORT}${suffix}`;
          filename = 'goals_report.xlsx';
          break;
        default:
          return;
      }

      const response = await axios.get(url, { responseType: 'blob' });
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url_blob = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url_blob;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url_blob);

      setMessage(
        `${reportType.charAt(0).toUpperCase() + reportType.slice(1)} report downloaded successfully!`
      );
    } catch (err: unknown) {
      console.error('Error downloading report:', err);
      setError(getApiErrorMessage(err, 'Failed to download report. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  if (!user || !isAdmin) {
    return (
      <PageShell title="Access Denied" subtitle="Admin access is required to view reports." />
    );
  }

  const navTabs = [
    { id: 'all' as TabType, label: 'All Insights', icon: Layers },
    { id: 'trends' as TabType, label: 'Trends & Flow', icon: TrendingUp },
    { id: 'sprints' as TabType, label: 'Sprint & Agile', icon: Target },
    { id: 'team' as TabType, label: 'Team & Workload', icon: Users },
    { id: 'exports' as TabType, label: 'Excel Exports', icon: FileSpreadsheet },
  ];

  return (
    <PageShell
      title="Reports & Analytics"
      actions={
        <>
          <button type="button" onClick={fetchAll} className="btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${summaryLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => downloadReport('tasks')}
            className="btn-primary text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            Export Tasks (Excel)
          </button>
        </>
      }
    >
      <div className="space-y-6">
        {/* Status Alerts */}
        {message && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm text-emerald-700 flex items-center justify-between shadow-sm">
            <span>{message}</span>
            <button
              onClick={() => setMessage('')}
              className="text-xs font-semibold hover:underline opacity-80"
            >
              Dismiss
            </button>
          </div>
        )}
        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-sm text-rose-700 flex items-center justify-between shadow-sm">
            <span>{error}</span>
            <button
              onClick={() => setError('')}
              className="text-xs font-semibold hover:underline opacity-80"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Navigation Tabs Bar */}
        <NavTabs<TabType>
          tabs={navTabs}
          activeTab={activeTab}
          onChange={setActiveTab}
        />

        {/* Tab Content Rendering */}
        {(activeTab === 'all' || activeTab === 'trends') && (
          <TrendsAnalytics
            trends={trends}
            summary={summary}
            cfd={cfd}
            loading={summaryLoading}
          />
        )}

        {(activeTab === 'all' || activeTab === 'sprints') && (
          <SprintAgileCharts
            sprints={sprints}
            selectedSprint={selectedSprint}
            onSelectSprint={(id) => {
              setSelectedSprint(id);
              if (id) loadBurndown(id);
            }}
            burndown={burndown}
            loading={summaryLoading}
          />
        )}

        {(activeTab === 'all' || activeTab === 'team') && (
          <>
            <TeamPerformanceSection
              teamPerf={teamPerf}
              heatmap={heatmap}
              loading={summaryLoading}
            />
            <ProjectHealthAndDeps
              projectHealth={projectHealth}
              timeReport={timeReport}
              loading={summaryLoading}
            />
          </>
        )}

        {activeTab === 'exports' && (
          <ExcelExportsSection
            dateRange={dateRange}
            setDateRange={setDateRange}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            priorityFilter={priorityFilter}
            setPriorityFilter={setPriorityFilter}
            summary={summary}
            canExport={isAdmin}
            exportLoading={loading}
            onDownloadReport={downloadReport}
          />
        )}
      </div>
    </PageShell>
  );
};

export default Reports;
