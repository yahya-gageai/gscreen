export function withdrawalsEnabled(
  nodeEnv = process.env.NODE_ENV,
  setting = process.env.WITHDRAWALS_ENABLED,
): boolean {
  if (nodeEnv === "production") return setting === "true";
  return setting !== "false";
}
