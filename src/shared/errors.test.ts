import { describe, it, expect } from 'vitest';
import {
  ErrorCode,
  MessagingError,
  serializeError,
  deserializeError,
} from './errors.js';

describe('MessagingError', () => {
  it('creates an error with code and message', () => {
    const error = new MessagingError(ErrorCode.Timeout, 'Request timed out');

    expect(error.code).toBe(ErrorCode.Timeout);
    expect(error.message).toBe('Request timed out');
    expect(error.name).toBe('MessagingError');
    expect(error.data).toBeUndefined();
  });

  it('creates an error with data', () => {
    const error = new MessagingError(ErrorCode.InvalidParams, 'Invalid params', { field: 'name' });

    expect(error.code).toBe(ErrorCode.InvalidParams);
    expect(error.data).toEqual({ field: 'name' });
  });

  it('creates from serialized error', () => {
    const serialized = {
      code: ErrorCode.HandlerError,
      message: 'Handler failed',
      data: { details: 'more info' },
      stack: 'Error: Handler failed\n    at ...',
    };

    const error = MessagingError.fromSerialized(serialized);

    expect(error.code).toBe(ErrorCode.HandlerError);
    expect(error.message).toBe('Handler failed');
    expect(error.data).toEqual({ details: 'more info' });
    expect(error.stack).toBe('Error: Handler failed\n    at ...');
  });

  it('serializes to serialized error', () => {
    const error = new MessagingError(ErrorCode.MethodNotFound, 'Method not found', { method: 'foo' });
    const serialized = error.toSerialized();

    expect(serialized.code).toBe(ErrorCode.MethodNotFound);
    expect(serialized.message).toBe('Method not found');
    expect(serialized.data).toEqual({ method: 'foo' });
    expect(serialized.stack).toBeDefined();
  });
});

describe('serializeError', () => {
  it('serializes MessagingError', () => {
    const error = new MessagingError(ErrorCode.Timeout, 'Timed out', { ms: 5000 });
    const serialized = serializeError(error);

    expect(serialized.code).toBe(ErrorCode.Timeout);
    expect(serialized.message).toBe('Timed out');
    expect(serialized.data).toEqual({ ms: 5000 });
  });

  it('serializes regular Error as HANDLER_ERROR', () => {
    const error = new Error('Something went wrong');
    const serialized = serializeError(error);

    expect(serialized.code).toBe(ErrorCode.HandlerError);
    expect(serialized.message).toBe('Something went wrong');
    expect(serialized.stack).toBeDefined();
  });

  it('serializes non-Error value as HANDLER_ERROR', () => {
    const serialized = serializeError('string error');

    expect(serialized.code).toBe(ErrorCode.HandlerError);
    expect(serialized.message).toBe('string error');
  });

  it('serializes object thrown as error', () => {
    const serialized = serializeError({ custom: 'error' });

    expect(serialized.code).toBe(ErrorCode.HandlerError);
    expect(serialized.message).toBe('[object Object]');
  });
});

describe('deserializeError', () => {
  it('creates MessagingError from serialized', () => {
    const serialized = {
      code: ErrorCode.Cancelled,
      message: 'Request cancelled',
    };

    const error = deserializeError(serialized);

    expect(error).toBeInstanceOf(MessagingError);
    expect(error.code).toBe(ErrorCode.Cancelled);
    expect(error.message).toBe('Request cancelled');
  });
});
