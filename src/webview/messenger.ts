import {
  type RequestMessage,
  type ResponseMessage,
  type NotificationMessage,
  isRequestMessage,
  isResponseMessage,
  isNotificationMessage,
} from '../shared/protocol.js';
import {
  ErrorCode,
  MessagingError,
  serializeError,
  deserializeError,
} from '../shared/errors.js';
import {
  type MessageSchema,
  type EmptySchema,
  type WebviewRequestMethods,
  type WebviewRequestParams,
  type WebviewRequestResult,
  type ExtensionRequestMethods,
  type ExtensionRequestParams,
  type ExtensionRequestResult,
  type WebviewNotificationMethods,
  type WebviewNotificationParams,
  type ExtensionNotificationMethods,
  type ExtensionNotificationParams,
  type RequestHandler,
  type NotificationHandler,
  type RequestOptions,
  DEFAULT_TIMEOUT,
} from '../shared/schema.js';
import { PendingRequestsManager } from './pending-requests.js';

/**
 * VS Code API interface for webview communication.
 */
interface VsCodeApi {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}

/**
 * Disposable interface compatible with VS Code.
 */
interface Disposable {
  dispose(): void;
}

/**
 * Declares the global acquireVsCodeApi function provided by VS Code.
 */
declare function acquireVsCodeApi(): VsCodeApi;

/**
 * Generates a unique ID, with fallback for browsers without crypto.randomUUID.
 */
function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  // Fallback for older browsers
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Messenger for the webview side.
 * Handles communication with the VS Code extension host via postMessage.
 */
export class WebviewMessenger<S extends MessageSchema = EmptySchema> implements Disposable {
  private readonly vscode: VsCodeApi;
  private readonly pendingRequests: PendingRequestsManager;
  private readonly requestHandlers = new Map<string, RequestHandler<unknown, unknown>>();
  private readonly notificationHandlers = new Map<string, Set<NotificationHandler<unknown>>>();
  private messageHandler: ((event: MessageEvent) => void) | null = null;
  private started = false;
  private disposed = false;

  constructor(options?: { defaultTimeout?: number }) {
    this.vscode = acquireVsCodeApi();
    this.pendingRequests = new PendingRequestsManager(options?.defaultTimeout ?? DEFAULT_TIMEOUT);
  }

  /**
   * Starts listening for messages from the extension.
   * Must be called before messages can be received.
   */
  start(): void {
    if (this.started || this.disposed) {
      return;
    }

    this.messageHandler = (event: MessageEvent) => {
      this.handleMessage(event.data);
    };

    window.addEventListener('message', this.messageHandler);
    this.started = true;
  }

  /**
   * Stops listening for messages from the extension.
   */
  stop(): void {
    if (!this.started || !this.messageHandler) {
      return;
    }

    window.removeEventListener('message', this.messageHandler);
    this.messageHandler = null;
    this.started = false;
  }

  /**
   * Sends a request to the extension and waits for a response.
   * @param method - The request method name
   * @param params - The request parameters
   * @param options - Optional request options (timeout)
   * @returns A promise that resolves with the response result
   */
  request<M extends WebviewRequestMethods<S>>(
    method: M,
    params: WebviewRequestParams<S, M & string>,
    options?: RequestOptions
  ): Promise<WebviewRequestResult<S, M & string>> {
    if (this.disposed) {
      return Promise.reject(new MessagingError(ErrorCode.Cancelled, 'Messenger has been disposed'));
    }

    const id = generateId();

    const message: RequestMessage = {
      type: 'request',
      id,
      method: method as string,
      params,
    };

    const promise = this.pendingRequests.add<WebviewRequestResult<S, M & string>>(
      id,
      method as string,
      options?.timeout
    );

    this.vscode.postMessage(message);

    return promise;
  }

  /**
   * Sends a notification to the extension (fire-and-forget).
   * @param method - The notification method name
   * @param params - The notification parameters
   */
  notify<M extends WebviewNotificationMethods<S>>(
    method: M,
    params: WebviewNotificationParams<S, M & string>
  ): void {
    if (this.disposed) {
      return;
    }

    const message: NotificationMessage = {
      type: 'notification',
      method: method as string,
      params,
    };

    this.vscode.postMessage(message);
  }

  /**
   * Registers a handler for incoming requests from the extension.
   * Only one handler can be registered per method.
   * @param method - The request method to handle
   * @param handler - The handler function
   * @returns A disposable to unregister the handler
   */
  onRequest<M extends ExtensionRequestMethods<S>>(
    method: M,
    handler: RequestHandler<ExtensionRequestParams<S, M & string>, ExtensionRequestResult<S, M & string>>
  ): Disposable {
    this.requestHandlers.set(method as string, handler as RequestHandler<unknown, unknown>);

    return {
      dispose: () => {
        this.requestHandlers.delete(method as string);
      },
    };
  }

  /**
   * Registers a handler for incoming notifications from the extension.
   * Multiple handlers can be registered per method.
   * @param method - The notification method to listen for
   * @param handler - The handler function
   * @returns A disposable to unregister the handler
   */
  onNotification<M extends ExtensionNotificationMethods<S>>(
    method: M,
    handler: NotificationHandler<ExtensionNotificationParams<S, M & string>>
  ): Disposable {
    let handlers = this.notificationHandlers.get(method as string);
    if (!handlers) {
      handlers = new Set();
      this.notificationHandlers.set(method as string, handlers);
    }

    handlers.add(handler as NotificationHandler<unknown>);

    return {
      dispose: () => {
        const h = this.notificationHandlers.get(method as string);
        if (h) {
          h.delete(handler as NotificationHandler<unknown>);
          if (h.size === 0) {
            this.notificationHandlers.delete(method as string);
          }
        }
      },
    };
  }

  /**
   * Handles an incoming message from the extension.
   */
  private handleMessage(message: unknown): void {
    if (isRequestMessage(message)) {
      this.handleRequest(message);
    } else if (isResponseMessage(message)) {
      this.handleResponse(message);
    } else if (isNotificationMessage(message)) {
      this.handleNotification(message);
    }
    // Ignore unknown message types
  }

  /**
   * Handles an incoming request from the extension.
   */
  private async handleRequest(message: RequestMessage): Promise<void> {
    const handler = this.requestHandlers.get(message.method);

    if (!handler) {
      this.sendResponse(message.id, undefined, {
        code: ErrorCode.MethodNotFound,
        message: `No handler registered for method '${message.method}'`,
      });
      return;
    }

    try {
      const result = await handler(message.params);
      this.sendResponse(message.id, result);
    } catch (error) {
      this.sendResponse(message.id, undefined, serializeError(error));
    }
  }

  /**
   * Handles an incoming response to a previous request.
   */
  private handleResponse(message: ResponseMessage): void {
    if (message.error) {
      const error = deserializeError(message.error);
      this.pendingRequests.reject(message.id, error);
    } else {
      this.pendingRequests.resolve(message.id, message.result);
    }
  }

  /**
   * Handles an incoming notification from the extension.
   */
  private handleNotification(message: NotificationMessage): void {
    const handlers = this.notificationHandlers.get(message.method);
    if (handlers) {
      for (const handler of handlers) {
        try {
          handler(message.params);
        } catch {
          // Notification handlers should not throw, but we silently ignore if they do
        }
      }
    }
  }

  /**
   * Sends a response back to the extension.
   */
  private sendResponse(
    id: string,
    result?: unknown,
    error?: { code: string; message: string; data?: unknown; stack?: string }
  ): void {
    const response: ResponseMessage = {
      type: 'response',
      id,
      ...(error ? { error } : { result }),
    };

    this.vscode.postMessage(response);
  }

  /**
   * Disposes the messenger, stopping message listening and cancelling all pending requests.
   */
  dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;
    this.stop();
    this.pendingRequests.cancelAll('Messenger disposed');
    this.requestHandlers.clear();
    this.notificationHandlers.clear();
  }
}
