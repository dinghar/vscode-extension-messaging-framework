import type { DefineRequest, DefineNotification, MessageSchema } from '../../../src/shared/index.js';

// Requests from webview to extension
type Increment = DefineRequest<'increment', { amount: number }, { value: number }>;
type SlowOperation = DefineRequest<'slowOperation', { delayMs: number }, { message: string }>;
type FailingOperation = DefineRequest<'failingOperation', Record<string, never>, never>;

// Requests from extension to webview
type GetInputValue = DefineRequest<'getInputValue', Record<string, never>, { value: string }>;

// Notifications from extension to webview
type CounterUpdated = DefineNotification<'counterUpdated', { value: number }>;
type LogMessage = DefineNotification<'log', { level: 'info' | 'warn' | 'error'; message: string }>;

// Notifications from webview to extension
type WebviewReady = DefineNotification<'webviewReady', Record<string, never>>;
type TriggerGetInput = DefineNotification<'triggerGetInput', Record<string, never>>;

export interface DemoSchema extends MessageSchema {
  webviewRequests: Increment | SlowOperation | FailingOperation;
  extensionRequests: GetInputValue;
  webviewNotifications: WebviewReady | TriggerGetInput;
  extensionNotifications: CounterUpdated | LogMessage;
}
