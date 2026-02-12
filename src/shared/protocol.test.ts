import { describe, it, expect } from 'vitest';
import {
  isRequestMessage,
  isResponseMessage,
  isNotificationMessage,
  isMessage,
} from './protocol.js';

describe('isRequestMessage', () => {
  it('returns true for valid request message', () => {
    const msg = { type: 'request', id: '123', method: 'test', params: {} };
    expect(isRequestMessage(msg)).toBe(true);
  });

  it('returns false for response message', () => {
    const msg = { type: 'response', id: '123', result: {} };
    expect(isRequestMessage(msg)).toBe(false);
  });

  it('returns false for missing id', () => {
    const msg = { type: 'request', method: 'test', params: {} };
    expect(isRequestMessage(msg)).toBe(false);
  });

  it('returns false for missing method', () => {
    const msg = { type: 'request', id: '123', params: {} };
    expect(isRequestMessage(msg)).toBe(false);
  });

  it('returns false for null', () => {
    expect(isRequestMessage(null)).toBe(false);
  });

  it('returns false for undefined', () => {
    expect(isRequestMessage(undefined)).toBe(false);
  });

  it('returns false for non-object', () => {
    expect(isRequestMessage('string')).toBe(false);
  });
});

describe('isResponseMessage', () => {
  it('returns true for valid response with result', () => {
    const msg = { type: 'response', id: '123', result: { data: 'test' } };
    expect(isResponseMessage(msg)).toBe(true);
  });

  it('returns true for valid response with error', () => {
    const msg = { type: 'response', id: '123', error: { code: 'ERR', message: 'fail' } };
    expect(isResponseMessage(msg)).toBe(true);
  });

  it('returns false for request message', () => {
    const msg = { type: 'request', id: '123', method: 'test', params: {} };
    expect(isResponseMessage(msg)).toBe(false);
  });

  it('returns false for missing id', () => {
    const msg = { type: 'response', result: {} };
    expect(isResponseMessage(msg)).toBe(false);
  });
});

describe('isNotificationMessage', () => {
  it('returns true for valid notification', () => {
    const msg = { type: 'notification', method: 'update', params: { value: 1 } };
    expect(isNotificationMessage(msg)).toBe(true);
  });

  it('returns false for request message', () => {
    const msg = { type: 'request', id: '123', method: 'test', params: {} };
    expect(isNotificationMessage(msg)).toBe(false);
  });

  it('returns false for missing method', () => {
    const msg = { type: 'notification', params: {} };
    expect(isNotificationMessage(msg)).toBe(false);
  });
});

describe('isMessage', () => {
  it('returns true for request', () => {
    const msg = { type: 'request', id: '123', method: 'test', params: {} };
    expect(isMessage(msg)).toBe(true);
  });

  it('returns true for response', () => {
    const msg = { type: 'response', id: '123', result: {} };
    expect(isMessage(msg)).toBe(true);
  });

  it('returns true for notification', () => {
    const msg = { type: 'notification', method: 'update', params: {} };
    expect(isMessage(msg)).toBe(true);
  });

  it('returns false for invalid message', () => {
    const msg = { type: 'unknown' };
    expect(isMessage(msg)).toBe(false);
  });
});
