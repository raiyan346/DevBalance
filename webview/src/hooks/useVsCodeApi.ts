import type { WebviewToExtensionMessage } from '../../../src/types';

interface VsCodeApi {
  postMessage(message: unknown): void;
  getState<T>(): T | undefined;
  setState<T>(state: T): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

let cachedApi: VsCodeApi | null = null;

export function getVsCodeApi(): VsCodeApi {
  if (cachedApi) {
    return cachedApi;
  }
  if (typeof acquireVsCodeApi === 'function') {
    cachedApi = acquireVsCodeApi();
    return cachedApi;
  }
  // Safe fallback when previewed outside VS Code
  cachedApi = {
    postMessage: () => undefined,
    getState: () => undefined,
    setState: () => undefined
  };
  return cachedApi;
}

export function postToExtension(message: WebviewToExtensionMessage): void {
  getVsCodeApi().postMessage(message);
}
