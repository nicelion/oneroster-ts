import { z } from "zod";

export const kinds = [
  "academicSessions",
  "categories",
  "classes",
  "classResources",
  "courses",
  "courseResources",
  "demographics",
  "enrollments",
  "lineItemLearningObjectiveIds",
  "lineItems",
  "lineItemScoreScales",
  "orgs",
  "resources",
  "resultLearningObjectiveIds",
  "results",
  "resultScoreScales",
  "roles",
  "scoreScales",
  "userProfiles",
  "userResources",
  "users"
] as const;
export type Kind = (typeof kinds)[number];
export type DataFilename = `${Kind}.csv`;
export type Mode = "bulk" | "delta";
export type CsvManifest = {
  "manifest.version": "1.0";
  "oneroster.version": "1.2";
  "source.systemName"?: string;
  "source.systemCode"?: string;
} & Record<`file.${Kind}`, Mode | "absent">;

export type RecordId<K extends Kind> = string & { readonly __record: K };
export const id = <K extends Kind>() =>
  z
    .string()
    .regex(/^[a-zA-Z0-9._/@-]{1,255}$/)
    .transform((value) => value as RecordId<K>);

export function standardFields<K extends Kind>(kind: K) {
  return {
    sourcedId: id<K>(),
    status: z.enum(["active", "tobedeleted"]).optional(),
    dateLastModified: z.iso.datetime({ precision: 3 }).brand<"Timestamp">().optional()
  };
}

export const extension = z.templateLiteral(["ext:", z.string()]).refine((value) => value.length > 4);
export const date = z.iso.date().brand<"Date">();

export const stringList = z.array(z.string().regex(/^[^,\r\ud800-\udfff]+$/u)).default([]);
