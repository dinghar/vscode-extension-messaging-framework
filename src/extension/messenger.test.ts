import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ExtensionMessenger } from './messenger.js';
import type { DefineRequest, DefineNotification, MessageSchema } from '../shared/schema.js';
import { ErrorCode } from '../shared/errors.js';

// Define test schema
type GetData = DefineRequest<'getData', { id: string }, { value: number }>;
type SetData = DefineRequest<'setData', { id: string; value: number }, void>;
type DataChanged = DefineNotification<'dataChanged', { id: string }>;
type LogMessage = DefineNotification<'logMessage', { text: string }>;

interface TestSchema extends MessageSchema {
  webviewRequests: GetData | SetData;
  extensionRequests: GetData;
  webviewNotifications: LogMessage;
  extensionNotifications: DataChanged;
}

// Mock webview
function createMockWebview() {
  const listeners: Array<(msg: unknown) => void> = [];

  return {
    postMessage: vi.fn(),
    onDidReceiveMessage: vi.fn((handler: (msg: unknown) => void) => {
      listeners.push(handler);
      return {
        dispose: () => {
          const index = listeners.indexOf(handler);
          if (index >= 0) listeners.splice(index, 1);
        },
      };
    }),
    simulateMessage: (msg: unknown) => {
      listeners.forEach((l) => l(msg));
    },
  };
}

describe('ExtensionMessenger', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Mock crypto.randomUUID
    vi.stubGlobal('crypto', {
      randomUUID: () => 'test-uuid-123',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('request', () => {
    it('sends request and receives response', async () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      const promise = messenger.request('getData', { id: 'item-1' });

      expect(webview.postMessage).toHaveBeenCalledWith({
        type: 'request',
        id: 'test-uuid-123',
        method: 'getData',
        params: { id: 'item-1' },
      });

      // Simulate response from webview
      webview.simulateMessage({
        type: 'response',
        id: 'test-uuid-123',
        result: { value: 42 },
      });

      const result = await promise;
      expect(result).toEqual({ value: 42 });
    });

    it('handles error response', async () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      const promise = messenger.request('getData', { id: 'item-1' });

      webview.simulateMessage({
        type: 'response',
        id: 'test-uuid-123',
        error: {
          code: ErrorCode.HandlerError,
          message: 'Something went wrong',
        },
      });

      await expect(promise).rejects.toThrow('Something went wrong');
    });

    it('times out if no response', async () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      const promise = messenger.request('getData', { id: 'item-1' }, { timeout: 1000 });

      vi.advanceTimersByTime(1000);

      await expect(promise).rejects.toThrow("Request 'getData' timed out after 1000ms");
    });

    it('rejects if messenger is disposed', async () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      messenger.dispose();

      await expect(messenger.request('getData', { id: 'item-1' })).rejects.toThrow(
        'Messenger has been disposed'
      );
    });
  });

  describe('notify', () => {
    it('sends notification', () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      messenger.notify('dataChanged', { id: 'item-1' });

      expect(webview.postMessage).toHaveBeenCalledWith({
        type: 'notification',
        method: 'dataChanged',
        params: { id: 'item-1' },
      });
    });

    it('does nothing if disposed', () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      messenger.dispose();
      messenger.notify('dataChanged', { id: 'item-1' });

      // postMessage not called for notification (only dispose cleanup)
      expect(webview.postMessage).not.toHaveBeenCalled();
    });
  });

  describe('onRequest', () => {
    it('handles incoming request and sends response', async () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      const handler = vi.fn().mockResolvedValue({ value: 100 });
      messenger.onRequest('getData', handler);

      webview.simulateMessage({
        type: 'request',
        id: 'webview-req-1',
        method: 'getData',
        params: { id: 'item-1' },
      });

      // Allow async handler to complete
      await vi.runAllTimersAsync();

      expect(handler).toHaveBeenCalledWith({ id: 'item-1' });
      expect(webview.postMessage).toHaveBeenCalledWith({
        type: 'response',
        id: 'webview-req-1',
        result: { value: 100 },
      });
    });

    it('handles synchronous handlers', async () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      messenger.onRequest('getData', ({ id }) => ({ value: parseInt(id, 10) || 0 }));

      webview.simulateMessage({
        type: 'request',
        id: 'webview-req-1',
        method: 'getData',
        params: { id: '42' },
      });

      await vi.runAllTimersAsync();

      expect(webview.postMessage).toHaveBeenCalledWith({
        type: 'response',
        id: 'webview-req-1',
        result: { value: 42 },
      });
    });

    it('sends error response when handler throws', async () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      messenger.onRequest('getData', () => {
        throw new Error('Handler error');
      });

      webview.simulateMessage({
        type: 'request',
        id: 'webview-req-1',
        method: 'getData',
        params: { id: 'item-1' },
      });

      await vi.runAllTimersAsync();

      expect(webview.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'response',
          id: 'webview-req-1',
          error: expect.objectContaining({
            code: ErrorCode.HandlerError,
            message: 'Handler error',
          }),
        })
      );
    });

    it('sends METHOD_NOT_FOUND for unhandled method', async () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      webview.simulateMessage({
        type: 'request',
        id: 'webview-req-1',
        method: 'unknownMethod',
        params: {},
      });

      await vi.runAllTimersAsync();

      expect(webview.postMessage).toHaveBeenCalledWith({
        type: 'response',
        id: 'webview-req-1',
        error: {
          code: ErrorCode.MethodNotFound,
          message: "No handler registered for method 'unknownMethod'",
        },
      });
    });

    it('unregisters handler when disposed', async () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      const handler = vi.fn().mockReturnValue({ value: 1 });
      const disposable = messenger.onRequest('getData', handler);

      disposable.dispose();

      webview.simulateMessage({
        type: 'request',
        id: 'webview-req-1',
        method: 'getData',
        params: { id: 'item-1' },
      });

      await vi.runAllTimersAsync();

      expect(handler).not.toHaveBeenCalled();
      expect(webview.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({ code: ErrorCode.MethodNotFound }),
        })
      );
    });
  });

  describe('onNotification', () => {
    it('handles incoming notification', () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      const handler = vi.fn();
      messenger.onNotification('logMessage', handler);

      webview.simulateMessage({
        type: 'notification',
        method: 'logMessage',
        params: { text: 'Hello' },
      });

      expect(handler).toHaveBeenCalledWith({ text: 'Hello' });
    });

    it('supports multiple handlers for same method', () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      const handler1 = vi.fn();
      const handler2 = vi.fn();
      messenger.onNotification('logMessage', handler1);
      messenger.onNotification('logMessage', handler2);

      webview.simulateMessage({
        type: 'notification',
        method: 'logMessage',
        params: { text: 'Hello' },
      });

      expect(handler1).toHaveBeenCalled();
      expect(handler2).toHaveBeenCalled();
    });

    it('unregisters handler when disposed', () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      const handler = vi.fn();
      const disposable = messenger.onNotification('logMessage', handler);

      disposable.dispose();

      webview.simulateMessage({
        type: 'notification',
        method: 'logMessage',
        params: { text: 'Hello' },
      });

      expect(handler).not.toHaveBeenCalled();
    });

    it('ignores errors in notification handlers', () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      const handler1 = vi.fn().mockImplementation(() => {
        throw new Error('Handler 1 error');
      });
      const handler2 = vi.fn();

      messenger.onNotification('logMessage', handler1);
      messenger.onNotification('logMessage', handler2);

      // Should not throw
      webview.simulateMessage({
        type: 'notification',
        method: 'logMessage',
        params: { text: 'Hello' },
      });

      expect(handler1).toHaveBeenCalled();
      expect(handler2).toHaveBeenCalled();
    });
  });

  describe('dispose', () => {
    it('cancels pending requests', async () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      const promise = messenger.request('getData', { id: 'item-1' });

      messenger.dispose();

      await expect(promise).rejects.toThrow('Messenger disposed');
    });

    it('is idempotent', () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      messenger.dispose();
      messenger.dispose(); // Should not throw
    });
  });

  describe('message filtering', () => {
    it('ignores invalid messages', () => {
      const webview = createMockWebview();
      const messenger = new ExtensionMessenger<TestSchema>(webview as never);

      const handler = vi.fn();
      messenger.onNotification('logMessage', handler);

      // These should be silently ignored
      webview.simulateMessage(null);
      webview.simulateMessage(undefined);
      webview.simulateMessage('string');
      webview.simulateMessage({ type: 'unknown' });
      webview.simulateMessage({ type: 'request' }); // Missing required fields

      expect(handler).not.toHaveBeenCalled();
    });
  });
});
