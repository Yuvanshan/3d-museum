import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred while loading the museum.',
    };
  }

  public componentDidCatch(error: Error) {
    console.error('Museum ErrorBoundary caught:', error);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#1b0c12] px-6 text-center text-[#f7f3eb]">
          <div className="max-w-md space-y-4">
            <div className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#d6b676]">
              The Museum of Us
            </div>
            <h1 className="font-editorial text-4xl font-medium text-[#fbf9f5]">
              Something interrupted the gallery.
            </h1>
            <p className="text-sm text-[#d6c9bc]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="cursor-pointer rounded-md bg-[#c5a059] px-5 py-2.5 text-xs font-semibold text-[#1e0d14] hover:bg-[#d6b676] transition-colors"
            >
              Reload Museum
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
