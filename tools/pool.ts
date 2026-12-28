// Runs a tool's jobs across worker threads. The tool's own file is the worker: it calls runInPool on the main thread,
// and serveJobs at the top level on any other.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";

export { isMainThread };

// one worker per physical core, assuming two threads each, since waves that share a core slow each other down
const DEFAULT_SIZE = Math.max(1, Math.floor(availableParallelism() / 2));

interface PoolOptions {
  readonly size?: number;
  readonly onResult?: (done: number, total: number) => void;
}

type Reply<R> = { readonly index: number; readonly result: R } | { readonly index: number; readonly error: string };

/**
 * Runs each job on a free worker and returns the results in job order. `onResult` runs as each one arrives, e.g. to show
 * progress. A job that throws rejects the whole run.
 */
export function runInPool<J, R>(
  file: string | URL,
  jobs: readonly J[],
  { size = Number(process.env.POOL_SIZE) || DEFAULT_SIZE, onResult }: PoolOptions = {},
): Promise<R[]> {
  const results = new Array<R>(jobs.length);
  let next = 0;
  let done = 0;
  return new Promise((resolve, reject) => {
    if (jobs.length === 0) {
      resolve([]);
      return;
    }
    const workers = Array.from({ length: Math.min(size, jobs.length) }, () => new Worker(file));
    const finish = (error?: Error) => {
      workers.forEach((worker) => void worker.terminate());
      if (error === undefined) {
        resolve(results);
      } else {
        reject(error);
      }
    };
    const give = (worker: Worker) => {
      if (next < jobs.length) {
        worker.postMessage({ index: next, job: jobs[next] });
        next++;
      }
    };
    for (const worker of workers) {
      worker.on("message", (reply: Reply<R>) => {
        if ("error" in reply) {
          finish(new Error(`job ${reply.index}: ${reply.error}`));
          return;
        }
        results[reply.index] = reply.result;
        done++;
        onResult?.(done, jobs.length);
        if (done === jobs.length) {
          finish();
        } else {
          give(worker);
        }
      });
      worker.on("error", (error) => finish(error));
      give(worker);
    }
  });
}

/** Runs the handler on each job from the main thread, in a worker that runInPool started. */
export function serveJobs<J, R>(handle: (job: J) => R | Promise<R>): void {
  parentPort!.on("message", async ({ index, job }: { index: number; job: J }) => {
    try {
      parentPort!.postMessage({ index, result: await handle(job) });
    } catch (error) {
      parentPort!.postMessage({
        index,
        error: error instanceof Error ? (error.stack ?? error.message) : String(error),
      });
    }
  });
}
