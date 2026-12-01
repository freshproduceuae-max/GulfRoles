/** Workers Free allows 50 subrequests per invocation. Stay under that. */
export const WORKER_SUBREQUEST_BUDGET = 40;

export class BudgetError extends Error {
  constructor() {
    super('subrequest budget');
    this.name = 'BudgetError';
  }
}

export function isBudgetError(error: unknown): boolean {
  return error instanceof Error && error.name === 'BudgetError';
}

export class SubrequestBudget {
  used = 0;
  skipped = 0;

  constructor(readonly limit = WORKER_SUBREQUEST_BUDGET) {}

  /** Count one outbound fetch or database call. False means do not make it. */
  consume(): boolean {
    if (this.used >= this.limit) {
      this.skipped += 1;
      return false;
    }
    this.used += 1;
    return true;
  }

  snapshot(): { used: number; limit: number; skipped: number } {
    return { used: this.used, limit: this.limit, skipped: this.skipped };
  }
}

export function budgetedFetch<T extends (...args: never[]) => Promise<unknown>>(
  fetchImpl: T,
  budget?: SubrequestBudget
): T {
  if (!budget) return fetchImpl;
  const wrapped = (async (...args: never[]) => {
    if (!budget.consume()) throw new BudgetError();
    return fetchImpl(...args);
  }) as T;
  return wrapped;
}
