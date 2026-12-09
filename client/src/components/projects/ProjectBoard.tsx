import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { ChevronDown, Pencil, Calendar } from 'lucide-react';
import ProjectNestedTasks from './ProjectNestedTasks';
import type { Project, ProjectStatus } from '../../types';

const PROJECT_COLUMNS: {
  status: ProjectStatus;
  label: string;
  color: string;
  dotColor: string;
  headerBg: string;
}[] = [
  {
    status: 'Planned',
    label: 'Planned',
    color: 'text-slate-700',
    dotColor: 'bg-slate-400',
    headerBg: 'bg-slate-100/90 border-slate-200',
  },
  {
    status: 'Active',
    label: 'Active',
    color: 'text-emerald-700',
    dotColor: 'bg-emerald-500',
    headerBg: 'bg-emerald-50/90 border-emerald-200',
  },
  {
    status: 'Paused',
    label: 'Paused',
    color: 'text-amber-700',
    dotColor: 'bg-amber-500',
    headerBg: 'bg-amber-50/90 border-amber-200',
  },
  {
    status: 'Completed',
    label: 'Completed',
    color: 'text-blue-700',
    dotColor: 'bg-blue-500',
    headerBg: 'bg-blue-50/90 border-blue-200',
  },
  {
    status: 'Archived',
    label: 'Archived',
    color: 'text-slate-500',
    dotColor: 'bg-slate-400',
    headerBg: 'bg-slate-100/60 border-slate-200',
  },
];

function ProjectCardContent({
  project,
  isAdmin,
  expandAllTasks,
  onEdit,
  onAddTask,
}: {
  project: Project;
  isAdmin: boolean;
  expandAllTasks: boolean;
  onEdit?: (projectId: string) => void;
  onAddTask?: (projectId: string) => void;
}) {
  const navigate = useNavigate();
  const progress = project.metrics?.progressPercent ?? 0;
  const daysLeft = project.targetDate
    ? Math.ceil((new Date(project.targetDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null;
  const isOverdue =
    daysLeft !== null &&
    daysLeft < 0 &&
    project.status !== 'Completed' &&
    project.status !== 'Archived';

  return (
    <>
      {/* Header: Title & Admin Edit */}
      <div className="flex items-start justify-between gap-2.5">
        <h4
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => navigate(`/projects/${project._id}`)}
          className="text-sm font-bold text-slate-800 hover:text-primary cursor-pointer line-clamp-2 flex-1 leading-snug"
        >
          {project.name}
        </h4>

        {isAdmin && onEdit && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onEdit(project._id)}
            className="p-1.5 -mt-0.5 -mr-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
            title="Edit Project"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Progress & Target Date */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
          <span className="text-slate-700 tabular-nums">{progress}% complete</span>
          {project.targetDate && (
            <span
              className={`inline-flex items-center gap-1 ${
                isOverdue ? 'text-rose-600 font-bold' : 'text-slate-500'
              }`}
            >
              <Calendar className="w-3 h-3 shrink-0" />
              {new Date(project.targetDate).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
              })}
            </span>
          )}
        </div>
        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Nested Tasks inside Project */}
      <ProjectNestedTasks
        projectId={project._id}
        tasks={project.tasks || []}
        isAdmin={isAdmin}
        forceExpanded={expandAllTasks}
        onAddTask={onAddTask}
      />
    </>
  );
}

function DraggableProjectCard({
  project,
  isAdmin,
  expandAllTasks,
  onEdit,
  onAddTask,
}: {
  project: Project;
  isAdmin: boolean;
  expandAllTasks: boolean;
  onEdit: (projectId: string) => void;
  onAddTask: (projectId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: project._id,
    disabled: !isAdmin,
    data: { project },
  });

  return (
    <div
      ref={setNodeRef}
      {...(isAdmin ? listeners : {})}
      {...(isAdmin ? attributes : {})}
      className={`rounded-2xl p-4 transition-all space-y-3 ${
        isAdmin ? 'cursor-grab active:cursor-grabbing' : ''
      } ${
        isDragging
          ? 'opacity-40 bg-primary-light/20 border-2 border-dashed border-primary/50'
          : 'bg-white border border-slate-200/90 shadow-sm hover:border-primary/40 hover:shadow-md'
      }`}
    >
      <ProjectCardContent
        project={project}
        isAdmin={isAdmin}
        expandAllTasks={expandAllTasks}
        onEdit={onEdit}
        onAddTask={onAddTask}
      />
    </div>
  );
}

function ProjectColumn({
  column,
  projects,
  isAdmin,
  expandAllTasks,
  onEdit,
  onAddTask,
}: {
  column: (typeof PROJECT_COLUMNS)[number];
  projects: Project[];
  isAdmin: boolean;
  expandAllTasks: boolean;
  onEdit: (projectId: string) => void;
  onAddTask: (projectId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.status });
  const [mobileExpanded, setMobileExpanded] = useState(true);

  return (
    <div className="flex flex-col w-full md:w-[296px] 2xl:flex-1 2xl:min-w-[260px] shrink-0">
      <button
        type="button"
        onClick={() => setMobileExpanded((prev) => !prev)}
        className={`flex items-center justify-between px-4 py-3 border text-left transition-colors md:cursor-default ${
          mobileExpanded ? 'rounded-t-2xl' : 'rounded-2xl md:rounded-b-none md:rounded-t-2xl'
        } ${column.headerBg}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-2 h-2 rounded-full shrink-0 ${column.dotColor}`} />
          <h3 className={`text-xs font-bold tracking-wide uppercase truncate ${column.color}`}>
            {column.label}
          </h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-full px-2.5 py-0.5 tabular-nums shadow-sm">
            {projects.length}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-500 transition-transform md:hidden ${
              mobileExpanded ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      <div
        ref={setNodeRef}
        className={`flex-1 rounded-b-2xl p-3 space-y-3.5 min-h-[240px] transition-colors border-x border-b border-slate-200/80 ${
          mobileExpanded ? 'flex flex-col' : 'hidden md:flex md:flex-col'
        } ${isOver ? 'bg-primary/5 ring-2 ring-inset ring-primary/30' : 'bg-slate-100/60'}`}
      >
        {projects.map((p) => (
          <DraggableProjectCard
            key={p._id}
            project={p}
            isAdmin={isAdmin}
            expandAllTasks={expandAllTasks}
            onEdit={onEdit}
            onAddTask={onAddTask}
          />
        ))}
        {projects.length === 0 && (
          <div className="flex items-center justify-center flex-1 min-h-[140px] text-xs font-medium text-slate-400 italic">
            No {column.label.toLowerCase()} projects
          </div>
        )}
      </div>
    </div>
  );
}

interface ProjectBoardProps {
  projects: Project[];
  isAdmin: boolean;
  expandAllTasks: boolean;
  onStatusChange: (projectId: string, nextStatus: ProjectStatus) => Promise<void>;
  onEditProject: (projectId: string) => void;
  onAddTask: (projectId: string) => void;
}

export default function ProjectBoard({
  projects,
  isAdmin,
  expandAllTasks,
  onStatusChange,
  onEditProject,
  onAddTask,
}: ProjectBoardProps) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const [activeProject, setActiveProject] = useState<Project | null>(null);

  const projectsByStatus = useCallback(
    (status: ProjectStatus) => projects.filter((p) => p.status === status),
    [projects],
  );

  const handleDragStart = (event: DragStartEvent) => {
    const proj = projects.find((p) => p._id === event.active.id);
    setActiveProject(proj || null);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveProject(null);
    if (!over || !isAdmin) return;

    const projectId = String(active.id);
    const nextStatus = String(over.id) as ProjectStatus;
    const project = projects.find((p) => p._id === projectId);
    if (!project || project.status === nextStatus) return;

    await onStatusChange(projectId, nextStatus);
  };

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="w-full overflow-x-auto pb-3">
        <div className="flex flex-col md:flex-row gap-5 items-stretch min-w-0">
          {PROJECT_COLUMNS.map((col) => (
            <ProjectColumn
              key={col.status}
              column={col}
              projects={projectsByStatus(col.status)}
              isAdmin={isAdmin}
              expandAllTasks={expandAllTasks}
              onEdit={onEditProject}
              onAddTask={onAddTask}
            />
          ))}
        </div>
      </div>
      <DragOverlay>
        {activeProject ? (
          <div className="bg-white border-2 border-primary/50 rounded-2xl p-4 shadow-xl w-[280px] opacity-95 space-y-3">
            <ProjectCardContent
              project={activeProject}
              isAdmin={false}
              expandAllTasks={false}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
