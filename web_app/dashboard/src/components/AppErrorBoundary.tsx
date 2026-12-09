import { Component, type ReactNode } from 'react';
import { AppErrorFallback } from './AppErrorFallback';

interface State { failed: boolean }

export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch() {
    // A production reporter may record a generated correlation ID, never tokens or request bodies.
  }

  render() {
    return this.state.failed ? <AppErrorFallback /> : this.props.children;
  }
}
