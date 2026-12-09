import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatCheckReport, isScopedUiFile, runCheck } from "./check.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

/**
 * PostToolUse hook for coding agents (Claude Code `Edit|Write`).
 * Reads tool payload JSON from stdin, checks if the edited file is a scoped
 * public UI file, and runs `ds check <file>` immediately.
 */
async function main() {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return;

  let filePath: string | undefined;
  try {
    const payload = JSON.parse(raw) as {
      tool_input?: { file_path?: string; path?: string };
    };
    filePath = payload.tool_input?.file_path ?? payload.tool_input?.path;
  } catch {
    return;
  }

  if (!filePath) return;

  const abs = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(REPO_ROOT, filePath);
  const rel = path.relative(REPO_ROOT, abs).split(path.sep).join("/");
  if (!isScopedUiFile(rel)) return;

  const report = runCheck(REPO_ROOT, [rel]);
  if (!report.ok) {
    process.stderr.write(`${formatCheckReport(report)}\n`);
    process.exitCode = 2;
  }
}

main();
