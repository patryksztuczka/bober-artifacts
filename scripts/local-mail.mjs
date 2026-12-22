import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

import { repositoryRoot } from "./dev-ports.mjs";

const mailDirectory = (root) => join(root, "apps", "infra", ".alchemy", "local", "email", "text");

const apiLog = (root) => join(root, ".dev", "logs", "api.log");

function headersByFile(log) {
  const headers = new Map();
  let to = undefined;
  let subject = undefined;

  for (const line of stripVTControlCharacters(log).split("\n")) {
    const field = /(?:^|\s)(?<name>To|Subject|Text): (?<value>.+)$/.exec(line)?.groups;

    if (field === undefined) continue;

    if (field.name === "To") to = field.value.trim();
    else if (field.name === "Subject") subject = field.value.trim();
    else headers.set(basename(field.value.trim()), { to, subject });
  }

  return headers;
}

export function localMail(root) {
  const directory = mailDirectory(root);

  if (!existsSync(directory)) return [];

  const log = apiLog(root);
  const headers = headersByFile(existsSync(log) ? readFileSync(log, "utf8") : "");

  return readdirSync(directory)
    .filter((name) => name.endsWith(".txt"))
    .map((name) => {
      const path = join(directory, name);

      return {
        to: headers.get(name)?.to,
        subject: headers.get(name)?.subject,
        text: readFileSync(path, "utf8"),
        sentAt: statSync(path).mtimeMs,
      };
    })
    .toSorted((left, right) => right.sentAt - left.sentAt);
}

export function printNewestMail(root) {
  const [newest] = localMail(root);

  if (newest === undefined) {
    process.stderr.write(`mail: nothing sent yet (no messages in ${mailDirectory(root)})\n`);

    return 1;
  }

  const unknown = "(not in .dev/logs/api.log)";

  process.stdout.write(
    `Sent:    ${new Date(newest.sentAt).toLocaleString()}\nTo:      ${newest.to ?? unknown}\nSubject: ${newest.subject ?? unknown}\n\n${newest.text.trimEnd()}\n`,
  );

  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = printNewestMail(repositoryRoot());
}
