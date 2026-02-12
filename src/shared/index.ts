// Protocol types and type guards
export type {
  RequestMessage,
  ResponseMessage,
  NotificationMessage,
  Message,
} from './protocol.js';

export {
  isRequestMessage,
  isResponseMessage,
  isNotificationMessage,
  isMessage,
} from './protocol.js';

// Error handling
export { ErrorCode, MessagingError, serializeError, deserializeError } from './errors.js';
export type { SerializedError } from './errors.js';

// Schema definition types
export type {
  DefineRequest,
  DefineNotification,
  MessageSchema,
  EmptySchema,
  ExtractMethods,
  ExtractParams,
  ExtractResult,
  WebviewRequestMethods,
  WebviewRequestParams,
  WebviewRequestResult,
  ExtensionRequestMethods,
  ExtensionRequestParams,
  ExtensionRequestResult,
  WebviewNotificationMethods,
  WebviewNotificationParams,
  ExtensionNotificationMethods,
  ExtensionNotificationParams,
  RequestHandler,
  NotificationHandler,
  RequestOptions,
} from './schema.js';

export { DEFAULT_TIMEOUT } from './schema.js';
