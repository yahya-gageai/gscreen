export function getAppUrl(
  appUrl = process.env.APP_URL,
  renderExternalUrl = process.env.RENDER_EXTERNAL_URL,
): URL | undefined {
  const url = appUrl?.trim() || renderExternalUrl?.trim();
  return url ? new URL(url) : undefined;
}
