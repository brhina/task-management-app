import { useState, type ReactNode } from 'react';
import { Search, SlidersHorizontal, X, RotateCcw, ArrowUpDown } from 'lucide-react';

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterItem {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
}

export interface FilterToggle {
  id: string;
  label: string;
  active: boolean;
  onToggle: () => void;
  activeTone?: 'primary' | 'danger';
  resetOnClear?: boolean;
}

export interface SortConfig {
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
}

interface FilterToolbarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  filters?: FilterItem[];
  toggles?: FilterToggle[];
  sort?: SortConfig;
  resultLabel?: string;
  actions?: ReactNode;
  surface?: 'card' | 'plain';
  onReset?: () => void;
}

export default function FilterToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  filters = [],
  toggles = [],
  sort,
  resultLabel,
  actions,
  surface = 'card',
  onReset,
}: FilterToolbarProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  const activeSelectCount = filters.filter((f) => f.value !== '' && f.value !== undefined).length;
  const activeToggleCount = toggles.filter((t) => t.resetOnClear !== false && t.active).length;
  const activeFilterCount = activeSelectCount + activeToggleCount;
  const hasSecondaryControls = filters.length > 0 || toggles.length > 0 || Boolean(sort);

  const handleClearAll = () => {
    onSearchChange('');
    filters.forEach((f) => f.onChange(''));
    toggles.forEach((t) => {
      if (t.resetOnClear !== false && t.active) {
        t.onToggle();
      }
    });
    onReset?.();
  };

  const getToggleClasses = (toggle: FilterToggle) => {
    if (!toggle.active) {
      return 'border-slate-200/90 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900';
    }
    if (toggle.activeTone === 'danger') {
      return 'border-rose-300 bg-rose-50 text-rose-700';
    }
    return 'border-primary/40 bg-primary-light/70 text-primary-hover';
  };

  const containerClasses =
    surface === 'card'
      ? 'bg-white p-3 rounded-2xl border border-slate-200/90 shadow-sm space-y-2.5 w-full'
      : 'space-y-2.5 w-full';

  return (
    <div className={containerClasses}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        {/* Search & Filter Controls */}
        <div className="flex flex-1 items-center gap-2 flex-wrap min-w-0">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[200px] lg:max-w-xs">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200/90 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-primary/25 focus:border-primary/60 transition-all"
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 transition-colors"
                title="Clear search"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Inline Filters, Toggles & Sort (Desktop/Tablet) */}
          {hasSecondaryControls && (
            <div className="hidden md:flex items-center gap-2 flex-wrap">
              {filters.map((filter) => (
                <select
                  key={filter.id}
                  id={filter.id}
                  aria-label={filter.label}
                  value={filter.value}
                  onChange={(e) => filter.onChange(e.target.value)}
                  className={`px-3 py-2 border rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/60 transition-all cursor-pointer ${
                    filter.value
                      ? 'border-primary/40 text-primary-hover bg-primary-light/60'
                      : 'border-slate-200/90 bg-slate-50 text-slate-700 hover:bg-slate-100/80'
                  }`}
                >
                  {filter.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label || `All ${filter.label}`}
                    </option>
                  ))}
                </select>
              ))}

              {toggles.map((toggle) => (
                <button
                  key={toggle.id}
                  type="button"
                  onClick={toggle.onToggle}
                  aria-pressed={toggle.active}
                  className={`px-3 py-2 border rounded-xl text-xs font-semibold transition-all cursor-pointer ${getToggleClasses(
                    toggle,
                  )}`}
                >
                  {toggle.label}
                </button>
              ))}

              {sort && (
                <div className="relative flex items-center">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                  <select
                    aria-label="Sort items"
                    value={sort.value}
                    onChange={(e) => sort.onChange(e.target.value)}
                    className="pl-7 pr-3 py-2 border border-slate-200/90 bg-slate-50 hover:bg-slate-100/80 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/60 transition-all cursor-pointer"
                  >
                    {sort.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Mobile Filter Drawer Trigger */}
          {hasSecondaryControls && (
            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={filtersOpen}
              className={`md:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-all shrink-0 ${
                filtersOpen || activeFilterCount > 0
                  ? 'border-primary/40 bg-primary-light/70 text-primary-hover'
                  : 'border-slate-200/90 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="flex items-center justify-center h-4 min-w-[16px] px-1 text-[10px] font-bold rounded-full bg-primary text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
          )}

          {/* Unified Reset Button */}
          {(searchValue || activeFilterCount > 0) && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200/70 rounded-xl transition-all shrink-0"
              title="Reset search and filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}
        </div>

        {/* Right Side Result Meta & Actions */}
        {(resultLabel || actions) && (
          <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0 flex-wrap">
            {resultLabel && (
              <span className="text-xs font-semibold text-slate-500 tabular-nums px-1">
                {resultLabel}
              </span>
            )}
            {actions}
          </div>
        )}
      </div>

      {/* Collapsible Mobile Filter Panel */}
      {hasSecondaryControls && filtersOpen && (
        <div className="md:hidden pt-2.5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filters.map((filter) => (
            <div key={filter.id} className="flex flex-col gap-1">
              <label
                htmlFor={`mobile-${filter.id}`}
                className="text-[11px] font-bold text-slate-500 uppercase tracking-wide"
              >
                {filter.label}
              </label>
              <select
                id={`mobile-${filter.id}`}
                value={filter.value}
                onChange={(e) => filter.onChange(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/60"
              >
                {filter.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label || `All ${filter.label}`}
                  </option>
                ))}
              </select>
            </div>
          ))}

          {sort && (
            <div className="flex flex-col gap-1">
              <label
                htmlFor="mobile-sort-select"
                className="text-[11px] font-bold text-slate-500 uppercase tracking-wide"
              >
                Sort By
              </label>
              <select
                id="mobile-sort-select"
                value={sort.value}
                onChange={(e) => sort.onChange(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary/60"
              >
                {sort.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {toggles.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 sm:col-span-2 pt-0.5">
              {toggles.map((toggle) => (
                <button
                  key={toggle.id}
                  type="button"
                  onClick={toggle.onToggle}
                  aria-pressed={toggle.active}
                  className={`px-3 py-1.5 border rounded-xl text-xs font-semibold transition-all ${getToggleClasses(
                    toggle,
                  )}`}
                >
                  {toggle.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
