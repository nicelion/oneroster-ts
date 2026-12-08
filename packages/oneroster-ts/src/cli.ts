#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { generateOneRosterDataset, type GeneratedDataFile, type OneRosterGeneratorConfig } from "./generator.js";
import { parseOneRosterDirectory, parseOneRosterZip } from "./parser.js";
import { validateOneRosterDataset } from "./validation.js";
import { writeOneRosterZip } from "./writer.js";
import type { OneRosterMode } from "./types.js";

interface ParsedArgs {
  command?: string;
  positional: string[];
  flags: Record<string, string | boolean>;
}

/**
 * Run the OneRoster CLI programmatically.
 *
 * This is exported mainly for tests and embedded tooling. It returns the process
 * exit code instead of calling process.exit.
 *
 * @param argv CLI arguments without the node executable or script path.
 */
export async function runCli(argv = process.argv.slice(2)): Promise<number> {
  const parsed = parseArgs(argv);

  try {
    if (parsed.command === "generate") {
      return await runGenerate(parsed);
    }
    if (parsed.command === "validate") {
      return await runValidate(parsed);
    }
    printUsage();
    return parsed.command ? 1 : 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

async function runGenerate(parsed: ParsedArgs): Promise<number> {
  const out = stringFlag(parsed, "out");
  if (!out) {
    throw new Error("Missing required --out <path>");
  }

  const configPath = stringFlag(parsed, "config");
  const config: OneRosterGeneratorConfig = configPath
    ? (JSON.parse(await readFile(configPath, "utf8")) as OneRosterGeneratorConfig)
    : {};

  // CLI flags intentionally override config-file values.
  const mergedConfig = mergeConfigWithFlags(config, parsed.flags);
  const dataset = generateOneRosterDataset(mergedConfig);
  const validation = validateOneRosterDataset(dataset, { mode: mergedConfig.mode });
  if (!validation.valid) {
    for (const error of validation.errors) {
      console.error(formatValidationError(error));
    }
    return 1;
  }

  await writeOneRosterZip(dataset, out, {
    systemName: mergedConfig.systemName,
    systemCode: mergedConfig.systemCode
  });
  console.log(`Wrote ${out}`);
  return 0;
}

async function runValidate(parsed: ParsedArgs): Promise<number> {
  const target = parsed.positional[0];
  if (!target) {
    throw new Error("Missing ZIP or directory path");
  }

  const targetStat = await stat(target);
  const result = targetStat.isDirectory()
    ? await parseOneRosterDirectory(target)
    : await parseOneRosterZip(target);

  if (result.valid) {
    console.log("OneRoster dataset is valid");
    return 0;
  }

  for (const error of result.errors) {
    console.error(formatValidationError(error));
  }
  return 1;
}

function parseArgs(argv: string[]): ParsedArgs {
  const [command, ...rest] = argv;
  const flags: Record<string, string | boolean> = {};
  const positional: string[] = [];

  for (let index = 0; index < rest.length; index += 1) {
    const value = rest[index];
    if (!value) {
      continue;
    }
    if (value.startsWith("--")) {
      const [rawName, inlineValue] = value.slice(2).split("=", 2);
      if (!rawName) {
        continue;
      }
      if (inlineValue !== undefined) {
        flags[rawName] = inlineValue;
      } else {
        const next = rest[index + 1];
        if (next && !next.startsWith("--")) {
          flags[rawName] = next;
          index += 1;
        } else {
          flags[rawName] = true;
        }
      }
    } else {
      positional.push(value);
    }
  }

  return { command, positional, flags };
}

function mergeConfigWithFlags(
  config: OneRosterGeneratorConfig,
  flags: Record<string, string | boolean>
): OneRosterGeneratorConfig {
  return {
    ...config,
    mode: (stringFlag({ flags }, "mode") as OneRosterMode | undefined) ?? config.mode,
    seed: numberFlag(flags, "seed") ?? config.seed,
    files: listFlag(flags, "files") ?? config.files,
    counts: mergeCountsWithFlags(config.counts, flags)
  };
}

// Only write count keys for flags that were actually supplied. Leaving keys
// absent lets the generator apply its own defaults.
function mergeCountsWithFlags(
  counts: OneRosterGeneratorConfig["counts"],
  flags: Record<string, string | boolean>
): OneRosterGeneratorConfig["counts"] {
  const merged = { ...counts };
  setNumberFlag(merged, "districts", flags, "districts");
  setNumberFlag(merged, "schoolsPerDistrict", flags, "schools-per-district");
  setNumberFlag(merged, "studentsPerSchool", flags, "students-per-school");
  setNumberFlag(merged, "teachersPerSchool", flags, "teachers-per-school");
  setNumberFlag(merged, "adminsPerSchool", flags, "admins-per-school");
  setNumberFlag(merged, "parentsPerStudent", flags, "parents-per-student");
  setNumberFlag(merged, "coursesPerSchool", flags, "courses-per-school");
  setNumberFlag(merged, "classesPerSchool", flags, "classes-per-school");
  return merged;
}

function setNumberFlag(
  counts: NonNullable<OneRosterGeneratorConfig["counts"]>,
  countKey: keyof NonNullable<OneRosterGeneratorConfig["counts"]>,
  flags: Record<string, string | boolean>,
  flagName: string
) {
  const value = numberFlag(flags, flagName);
  if (value !== undefined) {
    counts[countKey] = value;
  }
}

function listFlag(flags: Record<string, string | boolean>, name: string): GeneratedDataFile[] | undefined {
  const value = flags[name];
  if (typeof value !== "string") {
    return undefined;
  }
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean) as GeneratedDataFile[];
}

function stringFlag(parsed: Pick<ParsedArgs, "flags">, name: string): string | undefined {
  const value = parsed.flags[name];
  return typeof value === "string" ? value : undefined;
}

function numberFlag(flags: Record<string, string | boolean>, name: string): number | undefined {
  const value = flags[name];
  if (typeof value !== "string") {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`--${name} must be a non-negative number`);
  }
  return parsed;
}

function formatValidationError(error: { file: string; row?: number; field?: string; message: string }) {
  const location = [error.file, error.row ? `row ${error.row}` : undefined, error.field]
    .filter(Boolean)
    .join(":");
  return `${location}: ${error.message}`;
}

function printUsage() {
  console.log(`Usage:
  oneroster generate --out ./oneroster.zip [--config ./oneroster.config.json]
  oneroster validate <zip-or-directory>

Common generate flags:
  --mode bulk|delta
  --files users,enrollments
  --seed 42
  --districts 1
  --schools-per-district 2
  --students-per-school 100
  --teachers-per-school 10
  --admins-per-school 2
  --parents-per-student 2
  --courses-per-school 6
  --classes-per-school 12`);
}

function isCliEntryPoint(entryPath: string | undefined): boolean {
  if (!entryPath) {
    return false;
  }

  try {
    // Package managers can launch the executable through a symlink.
    return import.meta.url === pathToFileURL(realpathSync(entryPath)).href;
  } catch {
    return false;
  }
}

if (isCliEntryPoint(process.argv[1])) {
  runCli().then((exitCode) => {
    process.exitCode = exitCode;
  });
}
