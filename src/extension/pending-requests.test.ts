import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PendingRequestsManager } from './pending-requests.js';
import { ErrorCode, MessagingError } from '../shared/errors.js';

describe('PendingRequestsManager', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('adds and resolves a request', async () => {
    const manager = new PendingRequestsManager(5000);

    const promise = manager.add<string>('req-1', 'test');
    expect(manager.size).toBe(1);
    expect(manager.has('req-1')).toBe(true);

    const resolved = manager.resolve('req-1', 'result');
    expect(resolved).toBe(true);
    expect(manager.size).toBe(0);
    expect(manager.has('req-1')).toBe(false);

    await expect(promise).resolves.toBe('result');
  });

  it('adds and rejects a request', async () => {
    const manager = new PendingRequestsManager(5000);

    const promise = manager.add('req-1', 'test');

    const error = new MessagingError(ErrorCode.HandlerError, 'Handler failed');
    const rejected = manager.reject('req-1', error);
    expect(rejected).toBe(true);
    expect(manager.size).toBe(0);

    await expect(promise).rejects.toThrow('Handler failed');
  });

  it('times out after default timeout', async () => {
    const manager = new PendingRequestsManager(1000);

    const promise = manager.add('req-1', 'slowMethod');

    vi.advanceTimersByTime(1000);

    await expect(promise).rejects.toThrow("Request 'slowMethod' timed out after 1000ms");
    expect(manager.size).toBe(0);
  });

  it('times out after custom timeout', async () => {
    const manager = new PendingRequestsManager(5000);

    const promise = manager.add('req-1', 'customTimeout', 500);

    vi.advanceTimersByTime(500);

    await expect(promise).rejects.toThrow("Request 'customTimeout' timed out after 500ms");
  });

  it('returns false when resolving unknown request', () => {
    const manager = new PendingRequestsManager(5000);

    const resolved = manager.resolve('unknown', 'result');
    expect(resolved).toBe(false);
  });

  it('returns false when rejecting unknown request', () => {
    const manager = new PendingRequestsManager(5000);

    const rejected = manager.reject('unknown', new Error('error'));
    expect(rejected).toBe(false);
  });

  it('cancels all pending requests', async () => {
    const manager = new PendingRequestsManager(5000);

    const promise1 = manager.add('req-1', 'test1');
    const promise2 = manager.add('req-2', 'test2');

    expect(manager.size).toBe(2);

    manager.cancelAll('Shutting down');

    expect(manager.size).toBe(0);

    await expect(promise1).rejects.toThrow('Shutting down');
    await expect(promise2).rejects.toThrow('Shutting down');
  });

  it('cancels all with default message', async () => {
    const manager = new PendingRequestsManager(5000);

    const promise = manager.add('req-1', 'test');

    manager.cancelAll();

    await expect(promise).rejects.toThrow('All pending requests cancelled');
  });

  it('handles multiple requests independently', async () => {
    const manager = new PendingRequestsManager(5000);

    const promise1 = manager.add<number>('req-1', 'test1');
    const promise2 = manager.add<string>('req-2', 'test2');
    const promise3 = manager.add<boolean>('req-3', 'test3');

    expect(manager.size).toBe(3);

    manager.resolve('req-2', 'second');
    expect(manager.size).toBe(2);

    manager.reject('req-1', new Error('first failed'));
    expect(manager.size).toBe(1);

    manager.resolve('req-3', true);
    expect(manager.size).toBe(0);

    await expect(promise1).rejects.toThrow('first failed');
    await expect(promise2).resolves.toBe('second');
    await expect(promise3).resolves.toBe(true);
  });

  it('clears timeout when resolved', async () => {
    const manager = new PendingRequestsManager(1000);

    const promise = manager.add('req-1', 'test');

    // Resolve before timeout
    vi.advanceTimersByTime(500);
    manager.resolve('req-1', 'result');

    // Advance past original timeout - should not cause issues
    vi.advanceTimersByTime(1000);

    await expect(promise).resolves.toBe('result');
  });

  it('clears timeout when rejected', async () => {
    const manager = new PendingRequestsManager(1000);

    const promise = manager.add('req-1', 'test');

    // Reject before timeout
    vi.advanceTimersByTime(500);
    manager.reject('req-1', new Error('early rejection'));

    // Advance past original timeout - should not cause issues
    vi.advanceTimersByTime(1000);

    await expect(promise).rejects.toThrow('early rejection');
  });
});
