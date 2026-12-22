import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const FIRST_PORT = 20_000;

const PORTS_PER_SLOT = 10;

const SLOTS = 1_000;

export const PORT_VARIABLES = {
  web: "DEV_WEB_PORT",
  api: "DEV_API_PORT",
};

const OFFSETS = { web: 0, api: 1 };

const DEFAULTS = {
  MEMBERS: "example.com",
  MAIL_FROM_EMAIL: "artifacts@example.com",
};

export const repositoryRoot = () => realpathSync(fileURLToPath(new URL("..", import.meta.url)));

const rootHash = (root) => createHash("sha256").update(resolve(root)).digest("hex");

const slotOf = (root) => Number.parseInt(rootHash(root).slice(0, 8), 16) % SLOTS;

function parsePort(name, value) {
  const port = Number(value);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`${name} must be a port number between 1 and 65535, got "${value}"`);
  }

  return port;
}

function devPorts(root, environment) {
  const base = FIRST_PORT + slotOf(root) * PORTS_PER_SLOT;
  const ports = {};

  for (const [service, variable] of Object.entries(PORT_VARIABLES)) {
    const override = environment[variable];

    ports[service] =
      override === undefined || override === ""
        ? base + OFFSETS[service]
        : parsePort(variable, override);
  }

  return ports;
}

function localValues(root) {
  const path = join(root, ".env.local");

  return existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};
}

const unsetDefaults = (values) =>
  Object.fromEntries(Object.entries(DEFAULTS).filter(([name]) => (values[name] ?? "") === ""));

export function devEnvironment(root, environment) {
  const values = { ...localValues(root), ...environment };
  const ports = devPorts(root, values);

  const urls = {
    web: `http://localhost:${String(ports.web)}`,
    api: `http://localhost:${String(ports.api)}`,
    content: `http://127.0.0.1:${String(ports.api)}`,
  };

  return {
    ports,
    urls,
    variables: {
      ...unsetDefaults(values),
      [PORT_VARIABLES.web]: String(ports.web),
      [PORT_VARIABLES.api]: String(ports.api),
      APP_ORIGIN: urls.web,
      CONTENT_ORIGIN: urls.content,
      AUTH_TRUSTED_ORIGINS: urls.api,
    },
  };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.write(
    `${JSON.stringify(devEnvironment(repositoryRoot(), process.env), undefined, 2)}\n`,
  );
}
