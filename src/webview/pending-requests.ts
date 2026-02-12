import { ErrorCode, MessagingError } from '../shared/errors.js';

/**
 * Represents a pending request waiting for a response.
 */
interface PendingRequest<T = unknown> {
  resolve: (value: T) => void;
  reject: (error: Error) => void;
  timeoutId: ReturnType<typeof setTimeout>;
  method: string;
}

/**
 * Manages pending requests with timeout handling.
 * This is a separate implementation for the webview side to avoid any
 * Node.js-specific dependencies.
 */
export class PendingRequestsManager {
  private readonly pending = new Map<string, PendingRequest>();
  private readonly defaultTimeout: number;

  constructor(defaultTimeout: number) {
    this.defaultTimeout = defaultTimeout;
  }

  /**
   * Adds a new pending request.
   * @param id - Unique request ID
   * @param method - The method name for error messages
   * @param timeout - Timeout in milliseconds (optional, uses default if not specified)
   * @returns A promise that resolves with the result or rejects on timeout/error
   */
  add<T>(id: string, method: string, timeout?: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timeoutMs = timeout ?? this.defaultTimeout;

      const timeoutId = setTimeout(() => {
        this.pending.delete(id);
        reject(
          new MessagingError(
            ErrorCode.Timeout,
            `Request '${method}' timed out after ${timeoutMs}ms`
          )
        );
      }, timeoutMs);

      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timeoutId,
        method,
      });
    });
  }

  /**
   * Resolves a pending request with a result.
   * @param id - The request ID
   * @param result - The result value
   * @returns true if the request was found and resolved, false otherwise
   */
  resolve(id: string, result: unknown): boolean {
    const pending = this.pending.get(id);
    if (!pending) {
      return false;
    }

    clearTimeout(pending.timeoutId);
    this.pending.delete(id);
    pending.resolve(result);
    return true;
  }

  /**
   * Rejects a pending request with an error.
   * @param id - The request ID
   * @param error - The error to reject with
   * @returns true if the request was found and rejected, false otherwise
   */
  reject(id: string, error: Error): boolean {
    const pending = this.pending.get(id);
    if (!pending) {
      return false;
    }

    clearTimeout(pending.timeoutId);
    this.pending.delete(id);
    pending.reject(error);
    return true;
  }

  /**
   * Cancels all pending requests with a cancellation error.
   * @param reason - Optional reason for cancellation
   */
  cancelAll(reason?: string): void {
    const error = new MessagingError(
      ErrorCode.Cancelled,
      reason ?? 'All pending requests cancelled'
    );

    for (const [id, pending] of this.pending) {
      clearTimeout(pending.timeoutId);
      pending.reject(error);
    }

    this.pending.clear();
  }

  /**
   * Returns the number of pending requests.
   */
  get size(): number {
    return this.pending.size;
  }

  /**
   * Checks if a request ID is pending.
   */
  has(id: string): boolean {
    return this.pending.has(id);
  }
}
