import React from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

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

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'Something unexpected interrupted GEOFRED. Please reload to continue safely.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('permission')) {
          readable =
            'Security check paused this action. Please make sure you are signed in with a verified Google account.';
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      if (error?.message) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('GEOFRED ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen geofred-canvas flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#16191B] border border-black/10 dark:border-white/10 rounded-2xl max-w-md w-full p-6 text-center space-y-4 shadow-md">
            <div className="w-12 h-12 rounded-2xl bg-[#FFC700]/25 text-[#111111] dark:text-[#FFC700] flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-extrabold text-[#111111] dark:text-white">
              GEOFRED Protected Recovery
            </h1>
            <p className="text-xs sm:text-sm text-[#555555] dark:text-[#A1A1AA] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reload GEOFRED</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
