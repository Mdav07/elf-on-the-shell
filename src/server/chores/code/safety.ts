import { createHash } from "node:crypto";

/** Hard limits on what goes to the model, whatever the config says. */
export const MAX_POOL_FILES = 40;
export const MAX_CONTEXT_FILES = 12;
export const MAX_CONTEXT_BYTES = 60_000;
export const MAX_FILE_BYTES = 30_000;

const TEXT_FILE = /\.(md|mdx|txt|rst|html|css|js|jsx|mjs|cjs|ts|tsx|mts|cts|py|rb|go|rs|java|kt|swift|c|h|cpp|hpp|cs|php|sh|sql|json|yaml|yml|toml)$/i;
const LOCKFILE = /(\.lock|\.lockb|^package-lock\.json|^npm-shrinkwrap\.json|^pnpm-lock\.ya?ml|^go\.sum)$/i;
/** Manifests and build files can run commands on install, so they are off limits entirely. */
const MANIFEST = /^(package\.json|deno\.jsonc?|composer\.json|pyproject\.toml|setup\.(py|cfg)|requirements.*\.txt|cargo\.toml|build\.rs|go\.mod|gemfile|rakefile|pom\.xml|build\.gradle(\.kts)?|makefile|justfile|dockerfile.*|pnpm-workspace\.ya?ml)$/i;
/** Deliberately broad: wrongly leaving a file alone is harmless. */
const SECRET_NAME = /secret|credential|passw(or)?d|token|private[-_.]?key|service[-_.]?account|^id_(rsa|dsa|ecdsa|ed25519)|(^|[._-])env([._-]|$)|\.(pem|key|p12|pfx|jks|keystore)$/i;

/** Why this path must not be read or changed, or null if it is fine. */
export function forbiddenPath(path: string): string | null {
  if (!path || /[\u0000-\u001f\u007f\\:`]/.test(path) || path.startsWith("/")) return "is not a plain path inside the repo";
  const parts = path.split("/");
  if (parts.some((part) => part === "" || part === "." || part === ".." || part !== part.trim())) return "is not a plain path inside the repo";
  // Covers .git, .github, .env, .npmrc, .husky and every other hidden config.
  if (parts.some((part) => part.startsWith("."))) return "is a hidden or settings file";
  if (parts.some((part) => SECRET_NAME.test(part))) return "may hold secrets";
  const name = parts.at(-1) ?? "";
  if (LOCKFILE.test(name)) return "is a lockfile";
  if (MANIFEST.test(name)) return "controls how the project is built";
  return null;
}

export const isReadable = (path: string) => !forbiddenPath(path) && TEXT_FILE.test(path) && !/(^|\/)(node_modules|vendor|dist|build)\//.test(path);

const SECRET_VALUES = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/g,
  /\b(AKIA|ASIA)[A-Z0-9]{16}\b/g,
  /\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,})/g,
  /\bglpat-[\w-]{16,}/g,
  /\b[sr]k[-_][\w-]{16,}/g,
  /\bxox[a-z]-[\w-]{10,}/g,
  /\bAIza[\w-]{30,}/g,
  /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/g,
  /(api[-_]?key|secret|token|passw(or)?d)["']?\s*[:=]\s*["'`][^\s"'`]{12,}["'`]/gi,
  /^\s*(export\s+)?[A-Z\d_]*(KEY|SECRET|TOKEN|PASSWORD)=["']?[^\s"'$]{8,}/gm,
];

export const findSecrets = (text: string) => SECRET_VALUES.flatMap((pattern) => text.match(pattern) ?? []);
export const addsSecret = (before: string, after: string) => findSecrets(after).some((secret) => !before.includes(secret));
export const redactSecrets = (text: string) => SECRET_VALUES.reduce((out, pattern) => out.replace(pattern, "[hidden]"), text);

export const fingerprint = (content: string) => createHash("sha256").update(content).digest("hex");

export function assertAllowedRepo(repo: string, allowed: string) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(allowed) || repo !== allowed) throw new Error("The elf is not allowed to change that repo.");
}
