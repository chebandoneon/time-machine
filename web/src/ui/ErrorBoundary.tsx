import { Component, ReactNode } from "react";

/** A rendering error shows a way out instead of a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error("TIME MACHINE crashed", error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="loading-screen">
        <h2>Something went wrong</h2>
        <p className="muted small">{this.state.error.message}</p>
        <div className="btn-row">
          <button className="btn primary" onClick={() => { window.location.hash = "#/explore"; window.location.reload(); }}>Reload the app</button>
        </div>
      </div>
    );
  }
}
