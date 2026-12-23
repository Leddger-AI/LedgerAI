import { Component } from 'react';
import '../pages/HomePages.css';

const RELOADED_AT = 'led_reloaded_at';
const failedToDownload = (error) => /dynamically imported module|module script|preload CSS/i.test(error?.message || '');

/** Without this, React removes the whole page when any part of it fails.
    A page file that did not download is usually gone after a new release, or
    the connection dropped, so that is tried once more by reloading. */
export default class ErrorScreen extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    if (!failedToDownload(error)) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT)) < 60_000) return;
      sessionStorage.setItem(RELOADED_AT, Date.now());
      window.location.reload();
    } catch { /* no storage, so no way to stop at one: leave it to the button */ }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: '16px' }}>
        <div className="home-card" role="alert" style={{ maxWidth: '420px' }}>
          <h1 style={{ fontSize: '18px', marginBottom: '8px' }}>This page could not be opened</h1>
          <p style={{ fontSize: '14px', marginBottom: '16px' }}>{failedToDownload(this.state.error) ? 'Part of it did not download. Check your connection, then reload.' : 'Something went wrong on this page. Reloading usually helps.'}</p>
          <button type="button" className="home-btn primary" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </main>
    );
  }
}
