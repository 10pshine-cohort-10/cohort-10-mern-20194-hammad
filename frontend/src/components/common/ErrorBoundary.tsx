import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';
import styles from './ErrorBoundary.module.css';

type Props = {
  children: ReactNode;
  /** A custom fallback; receives a reset function that re-renders the children. */
  fallback?: (reset: () => void) => ReactNode;
};

type State = { hasError: boolean };

/**
 * Catches render errors below it so one broken component shows a friendly message
 * instead of a blank page. (Error boundaries must still be class components.)
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unexpected UI error', error, info.componentStack);
  }

  reset = (): void => {
    this.setState({ hasError: false });
  };

  override render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    if (this.props.fallback) return this.props.fallback(this.reset);

    return (
      <div className={styles.fallback} role="alert">
        <h1 className={styles.title}>Something went wrong</h1>
        <p className={styles.text}>
          This part of Inkwell hit an unexpected error. Your notes are safe on the server.
        </p>
        <div className={styles.actions}>
          <Button onClick={this.reset}>Try again</Button>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Reload page
          </Button>
        </div>
      </div>
    );
  }
}
