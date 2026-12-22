const SANDBOX =
  "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads";

export const contentPolicy = (appOrigin: string, sources: ReadonlyArray<string>) => {
  const from = (...own: ReadonlyArray<string>) => [...own, ...sources].join(" ") || "'none'";

  return [
    SANDBOX,
    "default-src 'none'",
    `script-src ${from("'unsafe-inline'", "'unsafe-eval'", "data:", "blob:")}`,
    `style-src ${from("'unsafe-inline'", "data:", "blob:")}`,
    `img-src ${from("data:", "blob:")}`,
    `font-src ${from("data:", "blob:")}`,
    `media-src ${from("data:", "blob:")}`,
    `connect-src ${from("data:", "blob:")}`,
    `worker-src ${from("data:", "blob:")}`,
    `frame-src ${from("data:", "blob:")}`,
    `form-action ${from()}`,
    `frame-ancestors ${appOrigin}`,
    "base-uri 'none'",
  ].join("; ");
};

export const contentHeaders = (policy: string) => ({
  "content-security-policy": policy,
  "access-control-allow-origin": "*",
  "cache-control": "private, no-store",
  "cross-origin-resource-policy": "cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
});
