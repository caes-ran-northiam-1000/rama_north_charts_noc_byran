import { Component, StrictMode, type ErrorInfo, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import NorthChartsWorkspace from "@/NorthChartsWorkspace";
import "./standalone.css";

interface BoundaryState {
  error: Error | null;
}

class ApplicationErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, _info: ErrorInfo): void {
    // Keep the failure visible without sending project data or diagnostics anywhere.
    console.error("NorthCharts encountered an unexpected application error.", error);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="standalone-error" role="alert">
          <span className="standalone-error-mark">!</span>
          <p className="standalone-eyebrow">NORTHCHARTS</p>
          <h1>The workspace could not continue</h1>
          <p>Your browser-stored projects have not been deliberately cleared. Reload the app to try again.</p>
          <details>
            <summary>Technical details</summary>
            <pre>{this.state.error.message}</pre>
          </details>
          <button type="button" onClick={() => window.location.reload()}>Reload workspace</button>
        </main>
      );
    }
    return this.props.children;
  }
}

const root = document.getElementById("root");
if (!root) {
  throw new Error("NorthCharts could not find its application root element.");
}

createRoot(root).render(
  <StrictMode>
    <ApplicationErrorBoundary>
      <a className="standalone-skip-link" href="#northcharts-main">Skip to workspace</a>
      <main id="northcharts-main">
        <NorthChartsWorkspace />
      </main>
    </ApplicationErrorBoundary>
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      console.warn("NorthCharts offline app-shell caching could not be enabled.", error);
    });
  });
}
