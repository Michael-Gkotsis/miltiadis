import { Component, type ReactNode } from 'react';
import { Callout } from '@/shared/ui/index.ts';
import { MESSAGES } from './messages.ts';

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
    return (
      <Callout
        tone="danger"
        role="alert"
        title={MESSAGES.failedTitle}
        actions={[
          {
            label: MESSAGES.reload,
            // Built again in place: the shell refuses every navigation, a page reload included.
            onPress: () => {
              this.props.onReload?.();
              this.setState({ hasFailed: false });
            },
          },
        ]}
      >
        {MESSAGES.failedText}
      </Callout>
    );
  }
}
