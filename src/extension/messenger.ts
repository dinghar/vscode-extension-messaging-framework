import type { Webview, Disposable } from 'vscode';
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
 * Messenger for the VS Code extension host side.
 * Handles communication with a webview via postMessage.
 */
export class ExtensionMessenger<S extends MessageSchema = EmptySchema> implements Disposable {
  private readonly webview: Webview;
  private readonly pendingRequests: PendingRequestsManager;
  private readonly requestHandlers = new Map<string, RequestHandler<unknown, unknown>>();
  private readonly notificationHandlers = new Map<string, Set<NotificationHandler<unknown>>>();
  private readonly messageListener: Disposable;
  private disposed = false;

  constructor(webview: Webview, options?: { defaultTimeout?: number }) {
    this.webview = webview;
    this.pendingRequests = new PendingRequestsManager(options?.defaultTimeout ?? DEFAULT_TIMEOUT);

    // Listen for messages from the webview
    this.messageListener = this.webview.onDidReceiveMessage((message: unknown) => {
      this.handleMessage(message);
    });
  }

  /**
   * Sends a request to the webview and waits for a response.
   * @param method - The request method name
   * @param params - The request parameters
   * @param options - Optional request options (timeout)
   * @returns A promise that resolves with the response result
   */
  request<M extends ExtensionRequestMethods<S>>(
    method: M,
    params: ExtensionRequestParams<S, M & string>,
    options?: RequestOptions
  ): Promise<ExtensionRequestResult<S, M & string>> {
    if (this.disposed) {
      return Promise.reject(new MessagingError(ErrorCode.Cancelled, 'Messenger has been disposed'));
    }

    const id = crypto.randomUUID();

    const message: RequestMessage = {
      type: 'request',
      id,
      method: method as string,
      params,
    };

    const promise = this.pendingRequests.add<ExtensionRequestResult<S, M & string>>(
      id,
      method as string,
      options?.timeout
    );

    this.webview.postMessage(message);

    return promise;
  }

  /**
   * Sends a notification to the webview (fire-and-forget).
   * @param method - The notification method name
   * @param params - The notification parameters
   */
  notify<M extends ExtensionNotificationMethods<S>>(
    method: M,
    params: ExtensionNotificationParams<S, M & string>
  ): void {
    if (this.disposed) {
      return;
    }

    const message: NotificationMessage = {
      type: 'notification',
      method: method as string,
      params,
    };

    this.webview.postMessage(message);
  }

  /**
   * Registers a handler for incoming requests from the webview.
   * Only one handler can be registered per method.
   * @param method - The request method to handle
   * @param handler - The handler function
   * @returns A disposable to unregister the handler
   */
  onRequest<M extends WebviewRequestMethods<S>>(
    method: M,
    handler: RequestHandler<WebviewRequestParams<S, M & string>, WebviewRequestResult<S, M & string>>
  ): Disposable {
    this.requestHandlers.set(method as string, handler as RequestHandler<unknown, unknown>);

    return {
      dispose: () => {
        this.requestHandlers.delete(method as string);
      },
    };
  }

  /**
   * Registers a handler for incoming notifications from the webview.
   * Multiple handlers can be registered per method.
   * @param method - The notification method to listen for
   * @param handler - The handler function
   * @returns A disposable to unregister the handler
   */
  onNotification<M extends WebviewNotificationMethods<S>>(
    method: M,
    handler: NotificationHandler<WebviewNotificationParams<S, M & string>>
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
   * Handles an incoming message from the webview.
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
   * Handles an incoming request from the webview.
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
   * Handles an incoming notification from the webview.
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
   * Sends a response back to the webview.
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

    this.webview.postMessage(response);
  }

  /**
   * Disposes the messenger, cancelling all pending requests.
   */
  dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;
    this.messageListener.dispose();
    this.pendingRequests.cancelAll('Messenger disposed');
    this.requestHandlers.clear();
    this.notificationHandlers.clear();
  }
}
