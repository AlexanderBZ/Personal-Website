import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEvalTasks, scoreTarget, type EvalScoreResult } from "./score.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

type Variant = "none" | "docs" | "docs-cli" | "docs-cli-agents" | "full";

const VALID_VARIANTS: Variant[] = [
  "none",
  "docs",
  "docs-cli",
  "docs-cli-agents",
  "full",
];

interface TaskSummary {
  taskId: string;
  passed: number;
  runs: number;
  results: EvalScoreResult[];
}

interface BaselineFile {
  variant: "full";
  recordedAt: string;
  tasks: Record<string, { passed: number; runs: number }>;
}

function parseArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
}

function copyDir(src: string, dest: string) {
  fs.cpSync(src, dest, {
    recursive: true,
    filter: (source) => {
      const rel = path.relative(REPO_ROOT, source);
      if (
        rel === ".git" ||
        rel === ".next" ||
        rel === "node_modules" ||
        rel.startsWith("evals/results")
      ) {
        return false;
      }
      return true;
    },
  });
}

function prepareWorkspace(variant: Variant): string {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `ds-eval-${variant}-`));
  copyDir(REPO_ROOT, tmpDir);

  // Symlink node_modules so `npm run ds` / `node` works without reinstalling.
  const srcModules = path.join(REPO_ROOT, "node_modules");
  if (fs.existsSync(srcModules)) {
    fs.symlinkSync(srcModules, path.join(tmpDir, "node_modules"), "dir");
  }

  const removeIfExists = (rel: string) => {
    fs.rmSync(path.join(tmpDir, rel), { recursive: true, force: true });
  };

  if (variant === "none") {
    removeIfExists("design-system");
    removeIfExists("scripts/ds");
    removeIfExists("AGENTS.md");
    removeIfExists("CLAUDE.md");
    removeIfExists(".claude");
  } else if (variant === "docs") {
    removeIfExists("scripts/ds");
    removeIfExists("AGENTS.md");
    removeIfExists("CLAUDE.md");
    removeIfExists(".claude");
  } else if (variant === "docs-cli") {
    removeIfExists("AGENTS.md");
    removeIfExists("CLAUDE.md");
    removeIfExists(".claude");
  } else if (variant === "docs-cli-agents") {
    removeIfExists(".claude/settings.json");
  }

  return tmpDir;
}

function runAgent(
  workspaceDir: string,
  agentCmd: string,
  prompt: string,
  target: string,
): boolean {
  const fullPrompt = `${prompt} Use this repo's design system. Write it to ${target}.`;
  const result = spawnSync(agentCmd, ["-p", fullPrompt], {
    cwd: workspaceDir,
    encoding: "utf8",
    timeout: 180_000,
  });
  return result.status === 0;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    process.stdout.write(
      `Usage: npm run ds:eval -- [--variant none|docs|docs-cli|docs-cli-agents|full] [--runs 1] [--task <id>] [--agent claude] [--save-baseline]\n`,
    );
    return;
  }

  const variant = (parseArg(args, "--variant") ?? "full") as Variant;
  if (!VALID_VARIANTS.includes(variant)) {
    process.stderr.write(
      `Invalid --variant "${variant}". Expected one of: ${VALID_VARIANTS.join(", ")}\n`,
    );
    process.exitCode = 1;
    return;
  }

  const runs = Math.max(1, Number.parseInt(parseArg(args, "--runs") ?? "1", 10));
  const taskFilter = parseArg(args, "--task");
  const agentCmd = parseArg(args, "--agent") ?? "claude";
  const saveBaseline = args.includes("--save-baseline");

  if (saveBaseline && variant !== "full") {
    process.stderr.write("Only --variant full can be saved as baseline.\n");
    process.exitCode = 1;
    return;
  }

  const allTasks = loadEvalTasks(REPO_ROOT);
  const tasks = taskFilter
    ? allTasks.filter((t) => t.id === taskFilter)
    : allTasks;

  if (tasks.length === 0) {
    process.stderr.write("No matching eval tasks found in evals/tasks/.\n");
    process.exitCode = 1;
    return;
  }

  const summaries: TaskSummary[] = [];

  for (const task of tasks) {
    const results: EvalScoreResult[] = [];
    for (let i = 0; i < runs; i += 1) {
      const workspaceDir = prepareWorkspace(variant);
      try {
        const exitedCleanly = runAgent(
          workspaceDir,
          agentCmd,
          task.prompt,
          task.target,
        );
        results.push(scoreTarget(workspaceDir, task, exitedCleanly));
      } finally {
        fs.rmSync(workspaceDir, { recursive: true, force: true });
      }
    }
    const passed = results.filter((r) => r.passed).length;
    summaries.push({ taskId: task.id, passed, runs, results });
  }

  const resultsDir = path.join(REPO_ROOT, "evals", "results");
  fs.mkdirSync(resultsDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const reportPath = path.join(resultsDir, `${timestamp}-${variant}.json`);
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ variant, runs, summaries }, null, 2),
    "utf8",
  );

  const baselinePath = path.join(REPO_ROOT, "evals", "baseline.json");
  const existingBaseline = fs.existsSync(baselinePath)
    ? (JSON.parse(fs.readFileSync(baselinePath, "utf8")) as BaselineFile)
    : null;

  process.stdout.write(`Eval results (variant=${variant}, runs=${runs}):\n`);
  for (const s of summaries) {
    let status = "";
    const prev = existingBaseline?.tasks[s.taskId];
    if (prev && prev.runs === s.runs) {
      if (s.passed < prev.passed - 1) status = " REGRESSED";
      else if (s.passed > prev.passed + 1) status = " improved";
    }
    process.stdout.write(`- ${s.taskId}: ${s.passed}/${s.runs}${status}\n`);
  }
  process.stdout.write(`Report saved to ${path.relative(REPO_ROOT, reportPath)}\n`);

  if (saveBaseline) {
    const baseline: BaselineFile = {
      variant: "full",
      recordedAt: new Date().toISOString(),
      tasks: Object.fromEntries(
        summaries.map((s) => [s.taskId, { passed: s.passed, runs: s.runs }]),
      ),
    };
    fs.writeFileSync(
      baselinePath,
      `${JSON.stringify(baseline, null, 2)}\n`,
      "utf8",
    );
    process.stdout.write("Updated evals/baseline.json.\n");
  }
}

main();
