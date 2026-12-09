interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  text?: string;
  message?: string;
  className?: string;
}

const LoadingSpinner = ({
  size = 'md',
  text,
  message,
  className = '',
}: LoadingSpinnerProps) => {
  const displayText = text ?? message ?? 'Loading...';
  const sizeClasses: Record<string, string> = {
    sm: 'h-5 w-5 border-2',
    md: 'h-10 w-10 border-[3px]',
    lg: 'h-12 w-12 border-4',
  };

  return (
    <div className={`flex flex-col items-center justify-center py-6 ${className}`}>
      <div
        className={`animate-spin rounded-full border-slate-200 border-t-primary ${sizeClasses[size]}`}
        role="status"
        aria-label={displayText || 'Loading'}
      >
        <span className="sr-only">{displayText || 'Loading'}</span>
      </div>
      {displayText && <p className="mt-3 text-xs sm:text-sm font-medium text-slate-500">{displayText}</p>}
    </div>
  );
};

export default LoadingSpinner;
