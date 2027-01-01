const NEW_ACCOUNT_DAYS = 7;

export type WithdrawalRiskInput = {
  accountCreatedAt: Date;
  recentReversalCount: number;
  requestsInLastDay: number;
};

export function assessWithdrawalRisk(input: WithdrawalRiskInput, now = new Date()): string[] {
  const flags: string[] = [];
  const accountAgeMs = now.getTime() - input.accountCreatedAt.getTime();

  if (accountAgeMs < NEW_ACCOUNT_DAYS * 24 * 60 * 60 * 1000) flags.push("new_account");
  if (input.recentReversalCount > 0) flags.push("recent_reversals");
  if (input.requestsInLastDay >= 3) flags.push("high_request_velocity");
  return flags;
}
