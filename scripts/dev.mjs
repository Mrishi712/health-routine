/**
 * Starts `next dev` and opens the app in the default browser once the server
 * is actually accepting requests.
 *
 * Next has no `--open` flag, and opening immediately would race the compile
 * and land on a connection error, so this polls the port first.
 *
 * Uses only Node builtins. `npm run dev:plain` skips the browser.
 */

import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const PORT = process.env.PORT ?? "3001";
const URL = `http://localhost:${PORT}`;
const READY_TIMEOUT_MS = 90_000;
const POLL_INTERVAL_MS = 300;

/*
 * Run Next's JS entrypoint on the current Node binary rather than shelling out
 * to the `next` wrapper. On Windows that wrapper is a .cmd, which Node refuses
 * to spawn without `shell: true` — and that triggers a deprecation warning.
 */
const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");

const server = spawn(process.execPath, [nextBin, "dev", "-p", PORT], { stdio: "inherit" });

/** Any HTTP response means the server is listening — 404 and 307 both count. */
async function isReady() {
  try {
    await fetch(URL, { signal: AbortSignal.timeout(2_000), redirect: "manual" });
    return true;
  } catch {
    return false;
  }
}

function openBrowser(url) {
  const [command, args] =
    process.platform === "win32"
      ? ["cmd", ["/c", "start", "", url]]
      : process.platform === "darwin"
        ? ["open", [url]]
        : ["xdg-open", [url]];

  const child = spawn(command, args, { stdio: "ignore", detached: true });
  child.on("error", () => console.log(`\n  Could not open a browser. Visit ${url}\n`));
  child.unref();
}

async function waitAndOpen() {
  const deadline = Date.now() + READY_TIMEOUT_MS;

  while (Date.now() < deadline) {
    if (server.exitCode !== null) return; // Server died while we waited.
    if (await isReady()) {
      openBrowser(URL);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }

  console.log(`\n  Server did not respond within ${READY_TIMEOUT_MS / 1000}s. Visit ${URL} manually.\n`);
}

waitAndOpen();

// Forward shutdown signals so Ctrl+C still stops the dev server cleanly.
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (server.exitCode === null) server.kill(signal);
  });
}

server.on("exit", (code) => process.exit(code ?? 0));
