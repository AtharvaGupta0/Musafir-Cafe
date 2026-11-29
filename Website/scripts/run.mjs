#!/usr/bin/env node
/**
 * Musafir Café — Universal Cross-Platform Runner
 * Works on Windows, macOS, and Linux with zero shell-specific dependencies.
 *
 * Usage:
 *   node Website/scripts/run.mjs            # Setup, build, seed if needed, and start server
 *   node Website/scripts/run.mjs --dev      # Start server in watch mode
 *   node Website/scripts/run.mjs --reseed   # Re-seed catalog before starting
 *   node Website/scripts/run.mjs --test     # Run typecheck & tests before starting
 *   node Website/scripts/run.mjs --no-build # Skip Vite builds
 *   node Website/scripts/run.mjs --check    # Run all prep steps (no server start)
 */

import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEBSITE_DIR = resolve(__dirname, "..");
const require = createRequire(import.meta.url);

const args = new Set(process.argv.slice(2));
const FLAG_DEV = args.has("--dev");
const FLAG_RESEED = args.has("--reseed");
const FLAG_TEST = args.has("--test");
const FLAG_NO_BUILD = args.has("--no-build");
const FLAG_CHECK = args.has("--check");

function log(step, msg) {
  console.log(`[musafir] ${step}: ${msg}`);
}

function fail(msg) {
  console.error(`[musafir] ERROR: ${msg}`);
  process.exit(1);
}

function checkNodeVersion() {
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 5)) {
    fail(`Node.js >= 22.5 is required for built-in node:sqlite (found ${process.versions.node}).`);
  }
}

function runNodeScript(scriptPath, scriptArgs = []) {
  const res = spawnSync(process.execPath, [scriptPath, ...scriptArgs], {
    cwd: WEBSITE_DIR,
    stdio: "inherit",
    env: process.env,
  });
  if (res.status !== 0) {
    fail(`Command failed: node ${scriptPath} ${scriptArgs.join(" ")}`);
  }
}

function getNpmCliPath() {
  if (process.env.npm_execpath && existsSync(process.env.npm_execpath)) {
    return process.env.npm_execpath;
  }
  const candidate = join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
  if (existsSync(candidate)) return candidate;
  const posixCandidate = resolve(dirname(process.execPath), "..", "lib", "node_modules", "npm", "bin", "npm-cli.js");
  if (existsSync(posixCandidate)) return posixCandidate;
  return null;
}

function runNpm(npmArgs) {
  const npmCli = getNpmCliPath();
  if (npmCli) {
    runNodeScript(npmCli, npmArgs);
    return;
  }
  const bin = process.platform === "win32" ? "npm.cmd" : "npm";
  const res = spawnSync(bin, npmArgs, {
    cwd: WEBSITE_DIR,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });
  if (res.status !== 0) {
    fail(`npm ${npmArgs.join(" ")} exited with code ${res.status}`);
  }
}

function ensureDependencies() {
  const nodeModules = join(WEBSITE_DIR, "node_modules");
  const honoCheck = join(nodeModules, "hono");
  if (!existsSync(nodeModules) || !existsSync(honoCheck)) {
    log("deps", "Installing dependencies in Website/...");
    runNpm(["install"]);
  } else {
    log("deps", "Dependencies already installed.");
  }
}

function ensureEnvFile() {
  const envPath = join(WEBSITE_DIR, ".env");
  const examplePath = join(WEBSITE_DIR, ".env.example");

  if (!existsSync(envPath)) {
    if (!existsSync(examplePath)) {
      fail("Missing .env.example in Website/");
    }
    copyFileSync(examplePath, envPath);
    log("env", "Created Website/.env from .env.example.");
  }

  let envText = readFileSync(envPath, "utf8");
  const placeholder = "ADMIN_TOKEN=change-me-to-a-long-random-secret";
  const emptyToken = /^ADMIN_TOKEN=\s*$/m;

  if (envText.includes(placeholder) || emptyToken.test(envText) || !/^ADMIN_TOKEN=/m.test(envText)) {
    const generated = randomBytes(32).toString("hex");
    if (envText.includes(placeholder)) {
      envText = envText.replace(placeholder, `ADMIN_TOKEN=${generated}`);
    } else if (emptyToken.test(envText)) {
      envText = envText.replace(emptyToken, `ADMIN_TOKEN=${generated}`);
    } else {
      envText += `\nADMIN_TOKEN=${generated}\n`;
    }
    writeFileSync(envPath, envText, "utf8");
    log("env", "Generated a secure random ADMIN_TOKEN in Website/.env (keep it private).");
  }

  // Parse .env into key/value checks without printing secrets
  const lines = envText.split(/\r?\n/);
  let port = "3000";
  let host = "127.0.0.1";
  let dbPath = join(WEBSITE_DIR, "musafir_cafe.db");
  let hasGeminiKey = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (k === "PORT" && v) port = v;
    if (k === "HOST" && v) host = v;
    if (k === "DB_PATH" && v) dbPath = resolve(WEBSITE_DIR, v);
    if (k === "GEMINI_API_KEY" && v.length > 0) hasGeminiKey = true;
  }

  if (!hasGeminiKey && !process.env.GEMINI_API_KEY) {
    log("warn", "GEMINI_API_KEY is not set in Website/.env — AI chat replies will return 503 until configured.");
  }

  return { port, host, dbPath };
}

function ensureDatabaseSeeded(dbPath) {
  const tsxCli = join(WEBSITE_DIR, "node_modules", "tsx", "dist", "cli.mjs");
  let needsSeed = FLAG_RESEED || !existsSync(dbPath);

  if (!needsSeed) {
    try {
      const { DatabaseSync } = require("node:sqlite");
      const db = new DatabaseSync(dbPath, { readOnly: true });
      const row = db.prepare("SELECT COUNT(*) AS cnt FROM products").get();
      db.close();
      if (!row || Number(row.cnt) === 0) {
        needsSeed = true;
      }
    } catch {
      needsSeed = true;
    }
  }

  if (needsSeed) {
    log("db", "Seeding real Musafir Café catalog into SQLite...");
    runNodeScript(tsxCli, [join(WEBSITE_DIR, "db", "seed.ts")]);
  } else {
    log("db", "SQLite database already initialized and populated.");
  }
}

function ensureBuilds() {
  if (FLAG_NO_BUILD) {
    log("build", "Skipped (--no-build).");
    return;
  }
  const viteCli = join(WEBSITE_DIR, "node_modules", "vite", "bin", "vite.js");
  const twCli = join(WEBSITE_DIR, "node_modules", "tailwindcss", "lib", "cli.js");
  log("build", "Building Website CSS...");
  runNodeScript(twCli, ["-i", "src/client/site.css", "-o", "public/css/site.css", "-c", "tailwind.site.config.js", "--minify"]);
  log("build", "Building Admin Dashboard SPA...");
  runNodeScript(viteCli, ["build", "--config", "src/client/admin/vite.config.ts"]);
  log("build", "Building ChatBot Shadow-DOM Widget...");
  runNodeScript(viteCli, ["build", "--config", "src/client/widget/vite.config.ts"]);
}

function runChecks() {
  if (!FLAG_TEST) return;
  log("check", "Running TypeScript typecheck & Vitest suite...");
  runNpm(["run", "typecheck"]);
  runNpm(["test"]);
}

function startServer({ host, port }) {
  const tsxCli = join(WEBSITE_DIR, "node_modules", "tsx", "dist", "cli.mjs");
  const entry = join(WEBSITE_DIR, "src", "server", "node-entry.ts");
  const tsxArgs = FLAG_DEV ? ["watch", entry] : [entry];

  log("start", `Launching unified server (${FLAG_DEV ? "watch" : "production"} mode)...`);
  log("info", `Website:  http://${host}:${port}/`);
  log("info", `Admin:    http://${host}:${port}/admin`);

  const child = spawn(process.execPath, [tsxCli, ...tsxArgs], {
    cwd: WEBSITE_DIR,
    stdio: "inherit",
    env: process.env,
  });

  const forwardSignal = (sig) => {
    if (!child.killed) child.kill(sig);
  };
  process.on("SIGINT", () => forwardSignal("SIGINT"));
  process.on("SIGTERM", () => forwardSignal("SIGTERM"));

  child.on("exit", (code) => {
    process.exit(code ?? 0);
  });
}

// ─── Main pipeline ────────────────────────────────────────────────────────────
checkNodeVersion();
ensureDependencies();
const runtime = ensureEnvFile();
ensureDatabaseSeeded(runtime.dbPath);
ensureBuilds();
runChecks();

if (FLAG_CHECK) {
  log("check", "All setup, build, and database checks completed cleanly.");
  process.exit(0);
}

startServer(runtime);
