import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUploadQueue } from './upload-queue';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createUploadQueue', () => {
  it('sends a burst once, without later changes postponing it', () => {
    const upload = vi.fn().mockResolvedValue(undefined);
    const queue = createUploadQueue(upload, 5000);
    for (let i = 0; i < 4; i += 1) {
      queue.schedule('r1');
      vi.advanceTimersByTime(1500);
    }
    expect(upload).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('flushes pending uploads at once, and only once', () => {
    const upload = vi.fn().mockResolvedValue(undefined);
    const queue = createUploadQueue(upload, 5000);
    queue.schedule('r1');
    queue.schedule('r2');
    queue.cancel('r2');
    queue.flush();
    expect(upload.mock.calls).toEqual([['r1']]);
    vi.advanceTimersByTime(10_000);
    expect(upload).toHaveBeenCalledTimes(1);
  });
});
