import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected error' };
  }

  componentDidCatch(error, info) {
    console.error('App crashed:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl shadow-lg border border-slate-200 p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">စာမျက်နှာ ဖွင့်ရာတွင် အမှားဖြစ်သွားပါသည်</h1>
            <p className="text-sm text-slate-600 break-words">{this.state.errorMessage}</p>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 bg-navy-900 text-white rounded-xl font-medium flex items-center justify-center gap-2 hover:bg-navy-800"
            >
              <RefreshCw className="w-4 h-4" />
              ပြန်လည်ဖွင့်မည် (Reload)
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
