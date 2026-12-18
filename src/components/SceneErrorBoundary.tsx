import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  onError: () => void;
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/** Catches WebGL / Three.js runtime errors so the app falls back to the 2D portfolio. */
export class SceneErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}
