/**
 * Standard error codes for messaging errors.
 */
export enum ErrorCode {
  /** The request timed out waiting for a response */
  Timeout = 'TIMEOUT',
  /** No handler registered for the requested method */
  MethodNotFound = 'METHOD_NOT_FOUND',
  /** The handler threw an error */
  HandlerError = 'HANDLER_ERROR',
  /** The request was cancelled */
  Cancelled = 'CANCELLED',
  /** Invalid request parameters */
  InvalidParams = 'INVALID_PARAMS',
  /** Internal error */
  InternalError = 'INTERNAL_ERROR',
}

/**
 * Serialized error format for transmission over postMessage.
 */
export interface SerializedError {
  code: string;
  message: string;
  data?: unknown;
  stack?: string;
}

/**
 * Error class for messaging errors with error codes.
 */
export class MessagingError extends Error {
  public readonly code: string;
  public readonly data?: unknown;

  constructor(code: string, message: string, data?: unknown) {
    super(message);
    this.name = 'MessagingError';
    this.code = code;
    this.data = data;

    // Maintains proper stack trace in V8 environments
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, MessagingError);
    }
  }

  /**
   * Creates a MessagingError from a SerializedError.
   */
  static fromSerialized(serialized: SerializedError): MessagingError {
    const error = new MessagingError(serialized.code, serialized.message, serialized.data);
    if (serialized.stack) {
      error.stack = serialized.stack;
    }
    return error;
  }

  /**
   * Serializes this error for transmission.
   */
  toSerialized(): SerializedError {
    return serializeError(this);
  }
}

/**
 * Serializes an error for transmission over postMessage.
 * Handles MessagingError specially, converting other errors to HANDLER_ERROR.
 */
export function serializeError(error: unknown): SerializedError {
  if (error instanceof MessagingError) {
    return {
      code: error.code,
      message: error.message,
      data: error.data,
      stack: error.stack,
    };
  }

  if (error instanceof Error) {
    return {
      code: ErrorCode.HandlerError,
      message: error.message,
      stack: error.stack,
    };
  }

  // Handle non-Error throws
  return {
    code: ErrorCode.HandlerError,
    message: String(error),
  };
}

/**
 * Deserializes an error from transmission.
 */
export function deserializeError(serialized: SerializedError): MessagingError {
  return MessagingError.fromSerialized(serialized);
}
