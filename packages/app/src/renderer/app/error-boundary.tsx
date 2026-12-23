import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Callout } from '@/shared/ui/index.ts';

/** The fallback in place of a workspace that failed. A function, for the hook that a class cannot use. */
function Failed({ onReload }: { readonly onReload: () => void }) {
  const { t } = useTranslation('errors');
  return (
    <Callout
      tone="danger"
      role="alert"
      title={t('workspace.title')}
      actions={[{ label: t('workspace.reload'), onPress: onReload }]}
    >
      {t('workspace.text')}
    </Callout>
  );
}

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
      <Failed
        onReload={() => {
          this.props.onReload?.();
          this.setState({ hasFailed: false });
        }}
      />
    );
  }
}
