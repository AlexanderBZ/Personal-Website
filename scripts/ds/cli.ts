import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatCheckReport, runCheck } from "./check.ts";
import {
  addPattern,
  getDocs,
  listExports,
  listTokens,
  searchDocs,
} from "./core.ts";
import { writeGeneratedDocs } from "./generate.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

const HELP = `Usage: npm run ds -- <command>

Commands:
  docs get <Name>              Props, Do/Don't, and example for one component or CSS primitive
  docs search <query>          Search components, tokens, and CSS primitives
  exports                      List all exported components, types, CSS primitives, and non-exports
  tokens list                  List every CSS custom property token from app/globals.css
  add <page|section> <path>    Scaffold a compliant starter page or section [--title "..."]
  check [files...]             Run deterministic design system checks
  generate                     Regenerate design-system/docs/* from source`;

function parseFlag(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1 || index + 1 >= args.length) return undefined;
  return args[index + 1];
}

function main() {
  const args = process.argv.slice(2);
  const [cmd, subcmd, ...rest] = args;

  if (!cmd || cmd === "--help" || cmd === "-h") {
    process.stdout.write(`${HELP}\n`);
    return;
  }

  if (cmd === "docs" && subcmd === "get") {
    const result = getDocs(REPO_ROOT, rest[0] ?? "");
    process.stdout.write(`${result.output}\n`);
    if (!result.ok) process.exitCode = 1;
    return;
  }

  if (cmd === "docs" && subcmd === "search") {
    const result = searchDocs(REPO_ROOT, rest.join(" "));
    process.stdout.write(`${result.output}\n`);
    if (!result.ok) process.exitCode = 1;
    return;
  }

  if (cmd === "exports") {
    const result = listExports();
    process.stdout.write(`${result.output}\n`);
    return;
  }

  if (cmd === "tokens" && subcmd === "list") {
    const result = listTokens(REPO_ROOT);
    process.stdout.write(`${result.output}\n`);
    return;
  }

  if (cmd === "add") {
    const pattern = subcmd ?? "";
    const targetPath = rest[0] ?? "";
    const title = parseFlag(rest, "--title");
    const result = addPattern(REPO_ROOT, pattern, targetPath, title);
    process.stdout.write(`${result.output}\n`);
    if (!result.ok) process.exitCode = 1;
    return;
  }

  if (cmd === "check") {
    const targetFiles = [subcmd, ...rest].filter(
      (arg): arg is string => Boolean(arg) && !arg.startsWith("-"),
    );
    const report = runCheck(REPO_ROOT, targetFiles);
    process.stdout.write(`${formatCheckReport(report)}\n`);
    if (!report.ok) process.exitCode = 1;
    return;
  }

  if (cmd === "generate") {
    const written = writeGeneratedDocs(REPO_ROOT);
    process.stdout.write(
      `Generated ${written.length} design system doc files in design-system/docs/.\n`,
    );
    return;
  }

  process.stderr.write(`Unknown command: ${args.join(" ")}\n\n${HELP}\n`);
  process.exitCode = 1;
}

main();
