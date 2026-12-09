import type { ReactNode } from 'react';
import Breadcrumbs from './Breadcrumbs';
import NotificationBell from './NotificationBell';

interface PageShellProps {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  topSlot?: ReactNode;
  children?: ReactNode;
}

function PageShell({ title, subtitle, actions, topSlot, children }: PageShellProps) {
  const hasHeaderContent = Boolean(title || subtitle || actions);

  return (
    <div className="space-y-4 sm:space-y-5">
      {topSlot}

      <div className="space-y-3">
        {/* Top Breadcrumbs & Desktop Notification Utility Row */}
        <div className="flex items-center justify-between gap-3 min-w-0 w-full">
          <div className="flex-1 min-w-0 overflow-hidden">
            <Breadcrumbs />
          </div>
          <div className="hidden md:flex items-center gap-2 shrink-0 ml-auto">
            <NotificationBell />
          </div>
        </div>

        {/* Title, Subtitle & Prominent Action Toolbar */}
        {hasHeaderContent && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-1">
            <div className="min-w-0 space-y-1">
              {title && (
                <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex flex-wrap items-center gap-2.5">
                  {title}
                </div>
              )}
              {subtitle && (
                <div className="text-slate-500 text-xs sm:text-sm leading-relaxed">
                  {subtitle}
                </div>
              )}
            </div>

            {actions && (
              <div className="flex flex-wrap items-center gap-2 shrink-0 md:justify-end">
                {actions}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="page-section">{children}</div>
    </div>
  );
}

export default PageShell;
