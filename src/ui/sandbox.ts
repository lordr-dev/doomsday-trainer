import type { App } from './app';

export function resetSandboxState(): void {}

export function renderSandbox(root: HTMLElement, app: App): void {
  void app;
  root.textContent = 'Sandbox';
}
