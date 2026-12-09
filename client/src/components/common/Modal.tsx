import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: string;
}

function Modal({ isOpen, onClose, title, subtitle, children, footer, maxWidth = 'sm:max-w-2xl' }: ModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-full items-end justify-center p-2.5 sm:items-center sm:p-4 text-center">
        <div
          ref={overlayRef}
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm transition-opacity"
          onClick={onClose}
        />
        <div
          className={`relative transform overflow-hidden rounded-2xl bg-white border border-gray-200 text-left shadow-2xl transition-all my-2 sm:my-6 w-full ${maxWidth}`}
        >
          <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-gray-200/70 bg-slate-50/50">
            <div className="min-w-0 flex-1">
              <div className="text-base sm:text-lg font-bold text-slate-800 leading-snug">{title}</div>
              {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 transition-colors p-1.5 rounded-xl hover:bg-slate-200/60 shrink-0"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="px-4 py-4 sm:px-6 sm:py-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
            {children}
          </div>
          {footer && (
            <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-t border-gray-200/70 bg-slate-50/50 flex flex-wrap items-center justify-end gap-2">
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Modal;
