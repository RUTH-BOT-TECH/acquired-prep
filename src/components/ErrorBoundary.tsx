import { Component, type ErrorInfo, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";

/**
 * The app had no error boundary, so a single bad render — a missing field on a
 * report, a question with malformed options — unmounted everything and left the
 * candidate on a white page with no way back. That is a brutal failure mode
 * mid-exam. This catches it, keeps the shell alive, and offers a way forward.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode; onReset?: () => void },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep it in the console for us; never show a stack to a student.
    console.error("Render failed:", error, info.componentStack);
  }

  reset = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="grid min-h-screen place-items-center bg-bg px-5">
        <div className="w-full max-w-[420px] rounded-[12px] border border-line bg-surface p-6 text-center">
          <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-flag/[0.12]">
            <TriangleAlert className="h-5 w-5 text-flag" />
          </div>
          <h1 className="mt-4 text-[17px] font-semibold">Something broke on this screen</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
            Your work is not lost — go back to your dashboard and the paper will be there.
            If it happens again, tell us what you were doing when it stopped.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <button
              onClick={this.reset}
              className="h-10 rounded-[7px] bg-brand text-[13.5px] font-semibold text-white hover:bg-brand-deep"
            >
              Try this screen again
            </button>
            <button
              onClick={() => {
                window.location.href = "/dashboard";
              }}
              className="h-10 rounded-[7px] border border-line text-[13.5px] font-medium hover:bg-surface-2"
            >
              Back to dashboard
            </button>
          </div>
          {import.meta.env.DEV && (
            <pre className="mt-4 max-h-32 overflow-auto rounded bg-surface-2 p-2 text-left text-[10px] text-muted">
              {error.message}
            </pre>
          )}
        </div>
      </div>
    );
  }
}
