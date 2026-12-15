import type { AuthoredFileSet } from "@nicelion/oneroster-ts";
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex } from "@noble/hashes/utils";
import { resolveConfig, type DistrictConfig, type ResolvedDistrictConfig, type Result } from "./config.js";
import { generateFileSet } from "./generate.js";
import { identitySpaces, type IdReservations } from "./identity.js";

/** A deeply frozen, JSON-serializable revision of one district. */
export interface Snapshot {
  /** All bulk records, suitable for the CSV writer. */
  readonly roster: AuthoredFileSet;
  /** Explicit overrides with organization IDs bound to the saved rows. */
  readonly config: DistrictConfig;
  /** Effective generation settings at this revision. */
  readonly settings: ResolvedDistrictConfig;
  /** IDs issued along this branch, including retired records. */
  readonly reservations: IdReservations;
  /** Zero for a baseline, increasing along one branch. */
  readonly revision: number;
  /** SHA-256 of the canonical JSON state including ancestry. */
  readonly revisionId: string;
  /** Immediate predecessor, or null at the baseline. */
  readonly parentId: string | null;
  /** Preceding revision IDs from baseline to parent. */
  readonly ancestors: string[];
}

export function observedIds(roster: AuthoredFileSet): IdReservations {
  const ids: IdReservations = {};
  for (const file of identitySpaces) {
    const part = roster.files[file];
    if (part) ids[file] = part.rows.map(row => row.sourcedId);
  }
  return ids;
}

function freeze<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) freeze(item);
    Object.freeze(value);
  }
  return value;
}

export function canonicalJson(input: unknown): string {
  return JSON.stringify(input, (_, value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
  });
}

export function sealSnapshot(input: Omit<Snapshot, "revisionId">): Snapshot {
  // A spread from a previous snapshot may still include its ID.
  const json = canonicalJson({ ...input, revisionId: undefined });
  return freeze({ ...JSON.parse(json), revisionId: bytesToHex(sha256(json)) });
}

/** Generate and retain one complete district, ready for storage or independent sessions. */
export function generateBaseline(input: DistrictConfig = {}): Result<Snapshot> {
  const generated = generateFileSet(input);
  if (!generated.valid) return generated;
  const roster = generated.data;
  const { schoolCount, schools, ...options } = input;
  const orgs = roster.files["orgs.csv"]!.rows;
  const config = {
    ...options,
    district: { ...input.district, sourcedId: orgs[0]!.sourcedId },
    schools: orgs.slice(1).map((org, index) => ({ ...schools?.[index], sourcedId: org.sourcedId }))
  };
  const resolved = resolveConfig(config);
  if (!resolved.valid) return resolved;
  const data = sealSnapshot({
    roster, config, settings: resolved.data, reservations: observedIds(roster),
    revision: 0, parentId: null, ancestors: []
  });
  return { valid: true, data, diagnostics: generated.diagnostics };
}

export function validateSnapshot(input: unknown): Result<Snapshot> {
  return { valid: true, data: sealSnapshot(input as Snapshot), diagnostics: [] };
}
