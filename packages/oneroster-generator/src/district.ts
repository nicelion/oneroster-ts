import type { DistrictConfig, Result } from "./config.js";
import { defaultPrefixes } from "./engine.js";
import { IdAllocator, IdError } from "./identity.js";
import { generateBaseline, validateSnapshot, type Snapshot } from "./snapshot.js";

/** An independent in-memory branch of one district. */
export interface District {
  /** Immutable revision suitable for JSON persistence. */
  readonly current: Snapshot;
  /** Inspect the next user ID for a school without reserving it. */
  previewUserId(kind: "student" | "parent" | "teacher" | "admin", schoolId: string): Result<string>;
}

function session(start: Result<Snapshot>): Result<District> {
  if (!start.valid) return start;
  const current = start.data;
  const data: District = {
    get current() { return current; },
    previewUserId(kind, schoolId) {
      const settings = current.settings;
      const school = settings.schools.find(plan => plan.sourcedId === schoolId);
      if (!school) return { valid: false, diagnostics: [{
        severity: "error", code: "unknown_school", path: "schoolId", message: "Choose an existing school."
      }] };
      const ids = new IdAllocator(current.reservations);
      const prefix = settings.idPrefixes?.[kind] ?? defaultPrefixes[kind];
      try {
        const id = ids.allocate(kind, prefix + "-1", {
          seed: settings.seed, year: settings.calendar.year, idFormats: school.idFormats,
          districtAbbreviation: settings.district?.abbreviation, schoolAbbreviation: school.abbreviation
        });
        return { valid: true, data: id, diagnostics: [] };
      } catch (error) {
        if (error instanceof IdError) return { valid: false, diagnostics: [error.diagnostic] };
        throw error;
      }
    }
  };
  return { valid: true, data, diagnostics: start.diagnostics };
}

/** Start a new session from generated records. */
export function createDistrict(config: DistrictConfig = {}): Result<District> {
  return session(generateBaseline(config));
}

/** Resume saved records or branch from a snapshot without regenerating the district. */
export function openDistrict(input: unknown): Result<District> {
  return session(validateSnapshot(input));
}
