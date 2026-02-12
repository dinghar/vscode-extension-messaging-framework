import type { SerializedError } from './errors.js';

/**
 * A request message that expects a response.
 */
export interface RequestMessage {
  type: 'request';
  id: string;
  method: string;
  params: unknown;
}

/**
 * A response message paired to a request by id.
 */
export interface ResponseMessage {
  type: 'response';
  id: string;
  result?: unknown;
  error?: SerializedError;
}

/**
 * A fire-and-forget notification message.
 */
export interface NotificationMessage {
  type: 'notification';
  method: string;
  params: unknown;
}

/**
 * Union of all message types.
 */
export type Message = RequestMessage | ResponseMessage | NotificationMessage;

/**
 * Type guard for RequestMessage.
 */
export function isRequestMessage(msg: unknown): msg is RequestMessage {
  return (
    typeof msg === 'object' &&
    msg !== null &&
    (msg as RequestMessage).type === 'request' &&
    typeof (msg as RequestMessage).id === 'string' &&
    typeof (msg as RequestMessage).method === 'string'
  );
}

/**
 * Type guard for ResponseMessage.
 */
export function isResponseMessage(msg: unknown): msg is ResponseMessage {
  return (
    typeof msg === 'object' &&
    msg !== null &&
    (msg as ResponseMessage).type === 'response' &&
    typeof (msg as ResponseMessage).id === 'string'
  );
}

/**
 * Type guard for NotificationMessage.
 */
export function isNotificationMessage(msg: unknown): msg is NotificationMessage {
  return (
    typeof msg === 'object' &&
    msg !== null &&
    (msg as NotificationMessage).type === 'notification' &&
    typeof (msg as NotificationMessage).method === 'string'
  );
}

/**
 * Type guard for any valid Message.
 */
export function isMessage(msg: unknown): msg is Message {
  return isRequestMessage(msg) || isResponseMessage(msg) || isNotificationMessage(msg);
}
