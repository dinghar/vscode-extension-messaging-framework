/**
 * Defines a request type with method name, params, and result types.
 */
export interface DefineRequest<
  TMethod extends string,
  TParams,
  TResult,
> {
  method: TMethod;
  params: TParams;
  result: TResult;
}

/**
 * Defines a notification type with method name and params.
 */
export interface DefineNotification<
  TMethod extends string,
  TParams,
> {
  method: TMethod;
  params: TParams;
}

/**
 * Base interface for defining a complete message schema.
 * Users extend this interface to define their protocol.
 */
export interface MessageSchema {
  /** Requests that can be sent from webview to extension */
  webviewRequests: DefineRequest<string, unknown, unknown>;
  /** Requests that can be sent from extension to webview */
  extensionRequests: DefineRequest<string, unknown, unknown>;
  /** Notifications that can be sent from webview to extension */
  webviewNotifications: DefineNotification<string, unknown>;
  /** Notifications that can be sent from extension to webview */
  extensionNotifications: DefineNotification<string, unknown>;
}

/**
 * Default empty schema for when no schema is provided.
 */
export interface EmptySchema extends MessageSchema {
  webviewRequests: never;
  extensionRequests: never;
  webviewNotifications: never;
  extensionNotifications: never;
}

// ============================================================================
// Type Extraction Utilities
// ============================================================================

/**
 * Extracts the method names from a request or notification union type.
 */
export type ExtractMethods<T> = T extends { method: infer M } ? M : never;

/**
 * Extracts the params type for a specific method from a union.
 */
export type ExtractParams<T, TMethod extends string> = T extends { method: TMethod; params: infer P }
  ? P
  : never;

/**
 * Extracts the result type for a specific method from a request union.
 */
export type ExtractResult<T, TMethod extends string> = T extends { method: TMethod; result: infer R }
  ? R
  : never;

// ============================================================================
// Schema Accessor Types
// ============================================================================

/**
 * Gets the method names for webview requests.
 */
export type WebviewRequestMethods<S extends MessageSchema> = ExtractMethods<S['webviewRequests']>;

/**
 * Gets the method names for extension requests.
 */
export type ExtensionRequestMethods<S extends MessageSchema> = ExtractMethods<S['extensionRequests']>;

/**
 * Gets the method names for webview notifications.
 */
export type WebviewNotificationMethods<S extends MessageSchema> = ExtractMethods<S['webviewNotifications']>;

/**
 * Gets the method names for extension notifications.
 */
export type ExtensionNotificationMethods<S extends MessageSchema> = ExtractMethods<S['extensionNotifications']>;

/**
 * Gets the params type for a webview request method.
 */
export type WebviewRequestParams<S extends MessageSchema, M extends string> = ExtractParams<
  S['webviewRequests'],
  M
>;

/**
 * Gets the result type for a webview request method.
 */
export type WebviewRequestResult<S extends MessageSchema, M extends string> = ExtractResult<
  S['webviewRequests'],
  M
>;

/**
 * Gets the params type for an extension request method.
 */
export type ExtensionRequestParams<S extends MessageSchema, M extends string> = ExtractParams<
  S['extensionRequests'],
  M
>;

/**
 * Gets the result type for an extension request method.
 */
export type ExtensionRequestResult<S extends MessageSchema, M extends string> = ExtractResult<
  S['extensionRequests'],
  M
>;

/**
 * Gets the params type for a webview notification method.
 */
export type WebviewNotificationParams<S extends MessageSchema, M extends string> = ExtractParams<
  S['webviewNotifications'],
  M
>;

/**
 * Gets the params type for an extension notification method.
 */
export type ExtensionNotificationParams<S extends MessageSchema, M extends string> = ExtractParams<
  S['extensionNotifications'],
  M
>;

// ============================================================================
// Handler Types
// ============================================================================

/**
 * Request handler function type.
 */
export type RequestHandler<TParams, TResult> = (params: TParams) => TResult | Promise<TResult>;

/**
 * Notification handler function type.
 */
export type NotificationHandler<TParams> = (params: TParams) => void;

// ============================================================================
// Request Options
// ============================================================================

/**
 * Options for sending a request.
 */
export interface RequestOptions {
  /** Timeout in milliseconds. Defaults to 30000 (30 seconds). */
  timeout?: number;
}

/**
 * Default timeout for requests in milliseconds.
 */
export const DEFAULT_TIMEOUT = 30000;
