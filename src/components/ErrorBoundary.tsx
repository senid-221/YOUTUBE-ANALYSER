import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
    return {
      hasError: true,
      message: error.message || (isEn ? 'An unexpected error occurred.' : 'Habaye ikibazo kitunguranye.'),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('CreatorPilot UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
      return (
        <div className="min-h-screen bg-[#070B14] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#0E1525] border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h1 className="text-lg font-semibold text-slate-100">
                {isEn ? 'Something went wrong' : 'Hari ikitagenze neza'}
              </h1>
            </div>
            <p className="text-sm text-slate-300 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              {isEn ? 'Reload Application' : 'Ongera Ufungure Urubuga'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
