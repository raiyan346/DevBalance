import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-4 m-3 db-card text-xs space-y-2">
          <div className="font-semibold text-red-400">DevBalance UI Error</div>
          <p className="opacity-80">{this.state.message}</p>
          <button
            type="button"
            className="db-btn-primary"
            onClick={() => this.setState({ hasError: false, message: '' })}
          >
            Reload View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
