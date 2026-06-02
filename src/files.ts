import type { ZodTypeAny } from "zod";
import {
  academicSessionRowSchema,
  classRowSchema,
  courseRowSchema,
  enrollmentRowSchema,
  allOneRosterManifestProperties,
  manifestRowSchema,
  orgRowSchema,
  roleRowSchema,
  userRowSchema
} from "./schemas.js";
import type { OneRosterDataset } from "./schemas.js";

export type DataFileName =
  | "academicSessions.csv"
  | "orgs.csv"
  | "courses.csv"
  | "classes.csv"
  | "users.csv"
  | "roles.csv"
  | "enrollments.csv";

export type OneRosterFileName = "manifest.csv" | DataFileName;

export type DatasetKey = Exclude<keyof OneRosterDataset, "manifest">;

/** Metadata that connects a OneRoster CSV file to its headers, schema, and dataset key. */
export interface CsvFileSpec {
  fileName: OneRosterFileName;
  datasetKey: keyof OneRosterDataset;
  headers: string[];
  schema: ZodTypeAny;
}

/** File definition for manifest.csv. */
export const manifestSpec: CsvFileSpec = {
  fileName: "manifest.csv",
  datasetKey: "manifest",
  headers: ["propertyName", "value"],
  schema: manifestRowSchema
};

/** File definitions for supported OneRoster rostering data files. */
export const dataFileSpecs = [
  {
    fileName: "academicSessions.csv",
    datasetKey: "academicSessions",
    headers: [
      "sourcedId",
      "status",
      "dateLastModified",
      "title",
      "type",
      "startDate",
      "endDate",
      "parentSourcedId",
      "schoolYear"
    ],
    schema: academicSessionRowSchema
  },
  {
    fileName: "orgs.csv",
    datasetKey: "orgs",
    headers: [
      "sourcedId",
      "status",
      "dateLastModified",
      "name",
      "type",
      "identifier",
      "parentSourcedId"
    ],
    schema: orgRowSchema
  },
  {
    fileName: "courses.csv",
    datasetKey: "courses",
    headers: [
      "sourcedId",
      "status",
      "dateLastModified",
      "schoolYearSourcedId",
      "title",
      "courseCode",
      "grades",
      "orgSourcedId",
      "subjects",
      "subjectCodes"
    ],
    schema: courseRowSchema
  },
  {
    fileName: "classes.csv",
    datasetKey: "classes",
    headers: [
      "sourcedId",
      "status",
      "dateLastModified",
      "title",
      "grades",
      "courseSourcedId",
      "classCode",
      "classType",
      "location",
      "schoolSourcedId",
      "termSourcedIds",
      "subjects",
      "subjectCodes",
      "periods"
    ],
    schema: classRowSchema
  },
  {
    fileName: "users.csv",
    datasetKey: "users",
    headers: [
      "sourcedId",
      "status",
      "dateLastModified",
      "enabledUser",
      "orgSourcedIds",
      "role",
      "username",
      "userIds",
      "givenName",
      "familyName",
      "middleName",
      "identifier",
      "email",
      "sms",
      "phone",
      "agentSourcedIds",
      "grades",
      "password"
    ],
    schema: userRowSchema
  },
  {
    fileName: "roles.csv",
    datasetKey: "roles",
    headers: [
      "sourcedId",
      "status",
      "dateLastModified",
      "userSourcedId",
      "roleType",
      "role",
      "beginDate",
      "endDate",
      "orgSourcedId",
      "userProfile"
    ],
    schema: roleRowSchema
  },
  {
    fileName: "enrollments.csv",
    datasetKey: "enrollments",
    headers: [
      "sourcedId",
      "status",
      "dateLastModified",
      "classSourcedId",
      "schoolSourcedId",
      "userSourcedId",
      "role",
      "primary",
      "beginDate",
      "endDate"
    ],
    schema: enrollmentRowSchema
  }
] as const satisfies readonly CsvFileSpec[];

export const csvFileSpecs = [manifestSpec, ...dataFileSpecs] as const;

/** Supported CSV file names including manifest.csv. */
export const supportedFileNames = csvFileSpecs.map((spec) => spec.fileName);

/** Supported data CSV file names, excluding manifest.csv. */
export const dataFileNames = dataFileSpecs.map((spec) => spec.fileName);
export { allOneRosterManifestProperties };

export const dataFileSpecByName = new Map(
  dataFileSpecs.map((spec) => [spec.fileName, spec])
);

export const dataFileSpecByDatasetKey = new Map(
  dataFileSpecs.map((spec) => [spec.datasetKey, spec])
);

export const csvFileSpecByName = new Map(
  csvFileSpecs.map((spec) => [spec.fileName, spec])
);
