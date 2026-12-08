import { Component } from 'react';
import { TriangleAlert } from 'lucide-react';
import { reloadOnce } from './AppUpdater.jsx';

const isChunkError = (err) => /dynamically imported module|Importing a module script failed|Failed to fetch|Loading chunk/i.test(err?.message || '');

/**
 * Catches a crash in one screen so the rest of the app (and the user's data)
 * stays usable instead of a blank page.
 */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[SpendWise] screen crashed', error, info?.componentStack);
    // A new version was deployed and this screen's file is gone: load the new version.
    if (isChunkError(error)) reloadOnce();
  }

  componentDidUpdate(prev) {
    // Navigating elsewhere clears the error.
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-md py-16 text-center">
        <span className="mx-auto mb-4 grid size-12 place-items-center rounded-xl bg-danger-soft text-danger">
          <TriangleAlert className="size-5" strokeWidth={1.5} aria-hidden="true" />
        </span>
        <h1 className="text-lg font-medium">This screen hit a problem</h1>
        <p className="mt-2 text-sm text-fg-2">Your entries are safe on this device. Reload to try again.</p>
        <div className="mt-6 flex justify-center gap-2">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload
          </button>
          <a href="/" className="btn btn-secondary">
            Go to Home
          </a>
        </div>
      </div>
    );
  }
}
