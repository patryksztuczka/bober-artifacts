import { Result } from "effect";

import { UnsupportedHostnamesError } from "./installation.errors.ts";

export type Hosting =
  | { readonly kind: "zone"; readonly appHost: string; readonly contentHost: string }
  | { readonly kind: "workers-dev"; readonly appWorker: string; readonly contentWorker: string };

const workersDevAddress = (hostname: string) =>
  /^(?<worker>[a-z0-9-]+)\.(?<account>[a-z0-9-]+)\.workers\.dev$/.exec(hostname)?.groups;

export const hostingOf = (
  app: URL,
  content: URL,
): Result.Result<Hosting, UnsupportedHostnamesError> => {
  const hostnames = [app.hostname, content.hostname];

  if (!hostnames.some((hostname) => hostname.endsWith("workers.dev"))) {
    return Result.succeed({
      kind: "zone",
      appHost: app.hostname,
      contentHost: content.hostname,
    });
  }

  const [appAddress, contentAddress] = hostnames.map(workersDevAddress);

  if (
    appAddress?.["worker"] === undefined ||
    contentAddress?.["worker"] === undefined ||
    appAddress["account"] !== contentAddress["account"]
  ) {
    return Result.fail(new UnsupportedHostnamesError({ hostnames }));
  }

  return Result.succeed({
    kind: "workers-dev",
    appWorker: appAddress["worker"],
    contentWorker: contentAddress["worker"],
  });
};
