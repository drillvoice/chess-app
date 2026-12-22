import { logger } from '../../logger';

export interface UploadQueue {
  /** Upload `id` within the delay. Further calls before then add nothing. */
  schedule: (id: string) => void;
  cancel: (id: string) => void;
  /** Upload everything pending now. */
  flush: () => void;
}

/**
 * Collects repeated changes to the same document into one upload.
 *
 * The wait runs from the first change and is not extended by later ones, so
 * steady use still uploads every `delayMs`. `upload` gets only the id and must
 * read the document when called: a copy captured earlier could be missing what
 * sync has merged in since. Pending ids are kept in memory only, which is safe
 * as long as the snapshot reconciler uploads whatever the cloud lacks.
 */
export function createUploadQueue(
  upload: (id: string) => Promise<void>,
  delayMs: number,
): UploadQueue {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const run = (id: string) => {
    clearTimeout(timers.get(id));
    timers.delete(id);
    upload(id).catch((error) => {
      logger.warn(`Cloud upload failed for ${id}; the next sync will retry it`, error);
    });
  };

  return {
    schedule(id) {
      if (!timers.has(id))
        timers.set(
          id,
          setTimeout(() => run(id), delayMs),
        );
    },
    cancel(id) {
      clearTimeout(timers.get(id));
      timers.delete(id);
    },
    flush() {
      for (const id of Array.from(timers.keys())) run(id);
    },
  };
}
