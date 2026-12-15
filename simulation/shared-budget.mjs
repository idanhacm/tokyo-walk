// One provider allowance shared by every resident room in a simulation.
//
// Each room still enforces its own call limit (ROOM_LIMITS.budgetCalls). This
// wrapper adds a single counter across all rooms that use it, so a busy room
// cannot spend what another room needs and a recreated room does not get a
// fresh allowance. Only a new sharedBudget() resets the count.
//
// A slot is reserved synchronously, before the provider is awaited, so two
// rooms racing for the last slot can never both reach the provider. A denied
// call throws, and room-dialogue.mjs answers with its scripted failure line.
// The wrapper keeps counters only: never prompts, histories or listener IDs.

export class BudgetSpent extends Error {
  constructor() {
    super('shared provider allowance spent');
    this.name = 'BudgetSpent';
  }
}

export function sharedBudget({ provider, allowance }) {
  if (!Number.isInteger(allowance) || allowance < 0) throw new RangeError('allowance must be a whole number of calls');
  const counts = { attempted: 0, admitted: 0, denied: 0, failed: 0 };
  return {
    allowance,
    counts,
    get remaining() {
      return allowance - counts.admitted;
    },
    // Pass this to createRoom({ provider }) in every room that shares the allowance.
    provider: {
      generate(request) {
        counts.attempted++;
        if (counts.admitted >= allowance) {
          counts.denied++;
          return Promise.reject(new BudgetSpent());
        }
        counts.admitted++; // reserved before anything is awaited
        return Promise.resolve()
          .then(() => provider.generate(request))
          .catch((err) => {
            counts.failed++; // the slot stays spent: no retries
            throw err;
          });
      },
    },
  };
}
