import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw =
      error instanceof Error && error.message
        ? error.message
        : 'Unexpected application error.';
    return { hasError: true, message: raw };
  }

  componentDidCatch(error: unknown) {
    console.error('[ErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#09090b] text-[#f8fafc] flex items-center justify-center p-6">
          <div className="surface-panel max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FF5500]/15 border border-[#FF5500]/35 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#FF5500]" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#FF5500]">
                  MONGOL FACEIT
                </div>
                <h1 className="font-display text-lg font-bold text-white">
                  Алдаа гарлаа / Something went wrong
                </h1>
              </div>
            </div>
            <p className="text-xs text-[#94a3b8] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="cta-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF5500] hover:bg-[#ff6a1f] text-white text-xs font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Дахин ачаалах / Reload</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
