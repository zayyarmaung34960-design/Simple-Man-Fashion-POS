import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { AuthProvider } from './contexts/AuthContext.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import './index.css';

// Android WebView keyboard viewport resize helper
if (typeof window !== 'undefined' && window.visualViewport) {
  const updateViewportHeight = () => {
    document.documentElement.style.setProperty('--app-height', `${window.visualViewport.height}px`);
  };
  window.visualViewport.addEventListener('resize', updateViewportHeight);
  updateViewportHeight();
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
