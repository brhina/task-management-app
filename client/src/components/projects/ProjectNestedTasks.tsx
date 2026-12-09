import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Plus, ListTree } from 'lucide-react';
import { getStatusColor } from '../../constants/taskStatus';
import type { Task } from '../../types';

const PRIORITY_DOT: Record<string, string> = {
  Critical: 'bg-rose-500',
  High: 'bg-orange-500',
  Medium: 'bg-amber-400',
  Low: 'bg-emerald-500',
};

interface ProjectNestedTasksProps {
  projectId: string;
  tasks: Task[];
  isAdmin: boolean;
  forceExpanded?: boolean;
  onAddTask?: (projectId: string) => void;
}

/**
 * Compact nested-tasks accordion rendered inside Project Kanban cards
 * so tasks stay cleanly grouped under their parent project.
 */
export default function ProjectNestedTasks({
  projectId,
  tasks,
  isAdmin,
  forceExpanded = false,
  onAddTask,
}: ProjectNestedTasksProps) {
  const [expanded, setExpanded] = useState(forceExpanded);

  useEffect(() => {
    setExpanded(forceExpanded);
  }, [forceExpanded]);

  const completedCount = tasks.filter((t) => t.status === 'Completed').length;

  return (
    <div
      className="pt-3 border-t border-slate-100 space-y-2"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-primary transition-colors"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
              expanded ? 'rotate-180' : ''
            }`}
          />
          <span>
            Tasks ({completedCount}/{tasks.length})
          </span>
        </button>

        {isAdmin && onAddTask && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddTask(projectId);
            }}
            className="inline-flex items-center gap-0.5 text-[10px] font-bold text-primary hover:text-primary-hover px-1.5 py-0.5 rounded bg-primary-light/60 hover:bg-primary-light transition-colors"
            title="Create task inside this project"
          >
            <Plus className="w-3 h-3" />
            Task
          </button>
        )}
      </div>

      {expanded && (
        <div className="space-y-1 max-h-44 overflow-y-auto pr-0.5">
          {tasks.length === 0 ? (
            <div className="text-[11px] text-slate-400 italic py-1.5 px-2 bg-slate-50 rounded-lg">
              No tasks yet
            </div>
          ) : (
            tasks.map((task) => {
              const subtaskCount = task.subtaskCount ?? task.subtasks?.length ?? 0;

              return (
                <Link
                  key={task._id}
                  to={`/tasks/${task._id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-slate-50/70 hover:bg-white hover:border-primary/30 px-2 py-1.5 transition-colors group"
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        PRIORITY_DOT[task.priority] || 'bg-slate-400'
                      }`}
                      title={`${task.priority} priority`}
                    />
                    <span
                      className={`text-[11px] font-medium truncate group-hover:text-primary ${
                        task.status === 'Completed'
                          ? 'line-through text-slate-400'
                          : 'text-slate-700'
                      }`}
                    >
                      {task.title}
                    </span>
                    {subtaskCount > 0 && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[10px] text-slate-400 shrink-0"
                        title={`${task.completedSubtaskCount ?? 0}/${subtaskCount} subtasks`}
                      >
                        <ListTree className="w-2.5 h-2.5" />
                        {subtaskCount}
                      </span>
                    )}
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${getStatusColor(
                      task.status,
                    )}`}
                  >
                    {task.status}
                  </span>
                </Link>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
