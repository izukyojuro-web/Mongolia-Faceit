import React from 'react';
import { AlertTriangle, Inbox } from 'lucide-react';

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 w-full rounded-xl bg-[#131316] border border-[#26262b] opacity-80"
        />
      ))}
    </div>
  );
};

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
}) => {
  return (
    <div className="surface-panel flex flex-col items-center justify-center text-center py-12 px-6 border-dashed">
      <div className="surface-sunken w-11 h-11 flex items-center justify-center mb-3.5 text-[#94a3b8]">
        <Inbox className="w-5 h-5" />
      </div>
      <h3 className="font-display text-lg font-bold text-[#f8fafc] mb-1">{title}</h3>
      <p className="text-sm text-[#94a3b8] max-w-md mb-5 leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="cta-primary px-5 py-2.5 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-sm font-bold cursor-pointer whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};

interface ErrorBannerProps {
  title?: string;
  message: string;
  onDismiss?: () => void;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({
  title = 'Action Required',
  message,
  onDismiss,
}) => {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 p-4 rounded-xl bg-[#ef4444]/10 border border-[#ef4444]/35 text-sm text-red-200"
    >
      <AlertTriangle className="w-5 h-5 text-[#ef4444] shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-red-100">{title}</div>
        <p className="text-red-200/90 mt-0.5 leading-relaxed">{message}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-medium text-red-300 hover:text-white px-2 py-1 rounded transition-colors cursor-pointer shrink-0"
        >
          Dismiss
        </button>
      )}
    </div>
  );
};
