// A deadline for one provider call, so that a reply that never arrives still
// ends a resident's turn. Offline, with an injected clock.
//
// Wrap the provider itself, inside any shared allowance:
//   const deadline = deadlineProvider({ provider });
//   const budget = sharedBudget({ provider: deadline.provider, allowance });
//   createRoom({ provider: budget.provider });
// A denied call then starts no timer, and an answer that comes after the
// deadline reaches neither the allowance's counters nor the room.
//
// A reply counts only if it settles before deadlineMs; at the deadline it is
// late. A late call resolves as an over-limit line, which room-dialogue.mjs
// already treats as a timeout: the talk ends and nothing is delivered. The
// time comes from the clock here, never from the provider's own ms. A
// rejection before the deadline passes through to the room's scripted line.
// Nothing is retried.
//
// The request gains a signal (AbortSignal), aborted at the deadline. A
// provider that ignores it keeps working, and inFlight counts it until it
// settles. The wrapper keeps counters only: never prompts, replies or IDs.
import { ROOM_LIMITS } from './room-dialogue.mjs';

const realClock = {
  now: () => performance.now(),
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (timer) => clearTimeout(timer),
};
const LONGEST = 2 ** 31 - 1; // a longer setTimeout fires at once

export function deadlineProvider({ provider, deadlineMs = ROOM_LIMITS.timeoutMs, clock = realClock }) {
  if (!(deadlineMs > 0 && deadlineMs <= LONGEST)) throw new RangeError('deadlineMs must be above 0 and fit a timer');
  const counts = { started: 0, replied: 0, failed: 0, timedOut: 0 };
  let inFlight = 0,
    pendingTimers = 0;
  return {
    deadlineMs,
    counts,
    // Provider calls not settled yet, with those abandoned at the deadline.
    get inFlight() {
      return inFlight;
    },
    get pendingTimers() {
      return pendingTimers;
    },
    provider: {
      generate(request) {
        counts.started++;
        const cancel = new AbortController(),
          began = clock.now();
        return new Promise((resolve, reject) => {
          let open = true;
          // Ends the turn once, whichever comes first; later calls do nothing.
          const finish = (outcome, end) => {
            if (!open) return;
            open = false;
            clock.clearTimeout(timer);
            pendingTimers--;
            counts[outcome]++;
            end();
          };
          const expire = () =>
            finish('timedOut', () => {
              // Infinity is over any room's limit, whatever its timeoutMs.
              resolve({ text: '', inputTokens: 0, cachedTokens: 0, outputTokens: 0, ms: Infinity });
              cancel.abort();
            });
          const timer = clock.setTimeout(expire, deadlineMs);
          pendingTimers++;
          // A busy process can run a reply before a timer that is already due.
          const settled = (outcome, end) => {
            inFlight--;
            const ms = clock.now() - began;
            if (ms >= deadlineMs) expire();
            else finish(outcome, () => end(ms));
          };
          inFlight++;
          Promise.resolve()
            .then(() => provider.generate({ ...request, signal: cancel.signal }))
            .then(
              (reply) => settled('replied', (ms) => resolve({ ...reply, ms })),
              (err) => settled('failed', () => reject(err)),
            );
        });
      },
    },
  };
}
