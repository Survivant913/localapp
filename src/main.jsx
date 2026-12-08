import { Component, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error('Erreur UI interceptée:', error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ minHeight: '100vh', background: '#09090b', color: '#f4f4f5', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', fontFamily: 'system-ui, sans-serif' }}>
          <div style={{ maxWidth: '480px', width: '100%', background: '#111113', border: '1px solid #27272a', borderRadius: '16px', padding: '24px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '8px' }}>Une erreur d'affichage est survenue</h2>
            <p style={{ fontSize: '13px', color: '#a1a1aa', marginBottom: '12px' }}>Copie ce message si le problème persiste :</p>
            <pre style={{ fontSize: '12px', color: '#fca5a5', background: '#09090b', border: '1px solid #27272a', borderRadius: '8px', padding: '12px', overflowX: 'auto', marginBottom: '16px', whiteSpace: 'pre-wrap' }}>
              {this.state.error?.message || String(this.state.error)}
            </pre>
            <button
              onClick={() => window.location.reload()}
              style={{ width: '100%', padding: '10px 16px', background: '#ffffff', color: '#09090b', fontWeight: 600, fontSize: '13px', borderRadius: '10px', border: 'none', cursor: 'pointer' }}
            >
              Recharger l'application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
)
