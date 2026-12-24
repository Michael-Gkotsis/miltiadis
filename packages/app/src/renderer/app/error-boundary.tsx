import { Component, lazy, Suspense, type ReactNode } from 'react';

// The fallback and the components it draws with stay out of the entry chunk.
const Failed = lazy(() => import('./failed.tsx').then((loaded) => ({ default: loaded.Failed })));

interface ErrorBoundaryProps {
  readonly children: ReactNode;
  /** Undoes what made the workspace fail, before it is built again. */
  readonly onReload?: () => void;
}

interface ErrorBoundaryState {
  readonly hasFailed: boolean;
}

// A class because React offers no function form of an error boundary (STD-REACT-09). The error itself
// is reported by the root's `onCaughtError` (`main.tsx`).
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasFailed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasFailed: true };
  }

  override render(): ReactNode {
    if (!this.state.hasFailed) return this.props.children;
    // Built again in place: the shell refuses every navigation, a page reload included.
    return (
      <Suspense fallback={null}>
        <Failed
          onReload={() => {
            this.props.onReload?.();
            this.setState({ hasFailed: false });
          }}
        />
      </Suspense>
    );
  }
}
