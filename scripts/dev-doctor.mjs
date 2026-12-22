import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { repositoryRoot } from "./dev-ports.mjs";
import { isAlive, readState } from "./dev.mjs";
import { localMail } from "./local-mail.mjs";

const DEMO_EMAIL = "demo@example.com";

const SIGN_IN_CODE = /(?<!\d)\d{6}(?!\d)/;

const cookieHeader = (setCookies) => setCookies.map((cookie) => cookie.split(";")[0]).join("; ");

async function request(url, init) {
  const response = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
    ...init,
  });

  return { status: response.status, body: await response.text(), headers: response.headers };
}

const postJson = (url, body, headers) =>
  request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

async function check(results, name, run) {
  try {
    const detail = await run();

    results.push({ name, ok: true, detail });
  } catch (error) {
    results.push({
      name,
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    });
  }
}

const fail = (message) => {
  throw new Error(message);
};

async function healthOf(url) {
  const response = await request(`${url}/api/health`, {});

  if (response.status !== 200 || !response.body.includes('"ok"')) {
    fail(
      `GET ${url}/api/health answered ${String(response.status)} ${response.body.slice(0, 200)}`,
    );
  }

  return `GET ${url}/api/health → 200 ${response.body}`;
}

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function sentCode(root, since) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const mail = localMail(root).find(
      (message) =>
        message.sentAt >= since &&
        message.to?.includes(DEMO_EMAIL) &&
        SIGN_IN_CODE.test(message.text),
    );

    const code = SIGN_IN_CODE.exec(mail?.text ?? "")?.[0];

    if (code !== undefined) return code;

    await delay(250);
  }

  return fail(`no sign-in code for ${DEMO_EMAIL}; run node scripts/dev.mjs mail to see the newest`);
}

async function signedInCookie(root, web) {
  const since = Date.now();

  const requested = await postJson(
    `${web}/api/auth/email-otp/send-verification-otp`,
    { email: DEMO_EMAIL, type: "sign-in" },
    {},
  );

  if (requested.status !== 200) {
    fail(`asking for a code answered ${String(requested.status)} ${requested.body.slice(0, 200)}`);
  }

  const otp = await sentCode(root, since);

  const signIn = await postJson(
    `${web}/api/auth/sign-in/email-otp`,
    { email: DEMO_EMAIL, otp },
    {},
  );

  if (signIn.status !== 200) {
    fail(`sign-in answered ${String(signIn.status)} ${signIn.body.slice(0, 200)}`);
  }

  return cookieHeader(signIn.headers.getSetCookie());
}

async function main() {
  const root = repositoryRoot();
  const state = readState(root);

  if (state === undefined || !isAlive(state.pid)) {
    process.stderr.write(
      "FAIL  pnpm dev is not running in this worktree (no live .dev/state.json)\n",
    );

    return 1;
  }

  const results = [];
  let cookie = undefined;

  await check(results, "launcher", () => {
    const dead = Object.entries(state.children).filter(([, pid]) => !isAlive(pid));

    if (dead.length > 0) fail(`dead: ${dead.map(([name]) => name).join(", ")}`);

    if (state.status !== "ready")
      fail(`status is "${String(state.status)}", wait for "dev: ready"`);

    return `pid ${String(state.pid)}, api ${String(state.children.api)}, web ${String(state.children.web)}`;
  });

  await check(results, "api", () => healthOf(state.urls.api));
  await check(results, "web proxy", () => healthOf(state.urls.web));

  await check(results, "web app", async () => {
    const page = await request(state.urls.web, {});

    if (page.status !== 200 || !page.body.includes('id="root"')) {
      fail(`GET ${state.urls.web} answered ${String(page.status)}`);
    }

    return `GET ${state.urls.web} → 200`;
  });

  await check(results, "content host", async () => {
    const response = await request(`${state.urls.content}/api/health`, {});

    if (response.status !== 404) {
      fail(
        `GET ${state.urls.content}/api/health answered ${String(response.status)}, expected 404`,
      );
    }

    return `GET ${state.urls.content}/api/health → 404, the api does not answer there`;
  });

  await check(results, "sign-in", async () => {
    cookie = await signedInCookie(root, state.urls.web);

    return `${DEMO_EMAIL} signed in with the code from the local mail`;
  });

  await check(results, "artifacts api", async () => {
    if (cookie === undefined) fail("skipped: no session");

    const listed = await request(`${state.urls.web}/api/artifacts`, { headers: { cookie } });

    if (listed.status !== 200) {
      fail(`GET /api/artifacts answered ${String(listed.status)} ${listed.body.slice(0, 200)}`);
    }

    return `GET /api/artifacts as ${DEMO_EMAIL} → 200, ${String(JSON.parse(listed.body).artifacts.length)} artifact(s)`;
  });

  for (const result of results) {
    process.stdout.write(`${result.ok ? "OK  " : "FAIL"}  ${result.name}: ${result.detail}\n`);
  }

  const failed = results.filter((result) => !result.ok).length;

  process.stdout.write(
    failed === 0
      ? `doctor: all ${String(results.length)} checks passed. Open ${state.urls.web}\n`
      : `doctor: ${String(failed)} of ${String(results.length)} checks failed. Logs: ${Object.values(state.logs).join(", ")}\n`,
  );

  return failed === 0 ? 0 : 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
