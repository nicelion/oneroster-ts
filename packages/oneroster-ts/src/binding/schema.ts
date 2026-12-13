import { scales } from "./scales.js";
import { resources } from "./resources.js";
import { gradebook } from "./gradebook.js";
import { enrollment } from "./enrollments.js";
import { academic } from "./academic.js";
import { identitySchemas } from "./identity.js";
import { z } from "zod";
import { standardFields, id, type DataFilename, type CsvManifest, type Mode } from "./common.js";
export * from "./common.js";

export const schemas = {
  ...resources,
  ...academic,
  ...gradebook,
  ...scales,
  "enrollments.csv": enrollment,
  ...identitySchemas,
  "orgs.csv": z.object({
    ...standardFields("orgs"),
    name: z.string().min(1),
    type: z.union([
      z.enum(["department", "school", "district", "local", "state", "national"]),
      z.templateLiteral(["ext:", z.string().min(1)])
    ]),
    identifier: z.string().optional(),
    parentSourcedId: id<"orgs">().optional()
  })
} satisfies Partial<Record<DataFilename, z.ZodObject>>;

export type ParsedRow = z.output<(typeof schemas)[keyof typeof schemas]>;

type Metadata = { [key: `metadata.${string}`]: string | undefined };
export type ParsedFileSet = {
  manifest: CsvManifest;
  /** Ordered CSV cells including the manifest, present only when parsed with includeCsv. */
  csv?: { name: string; headers: string[]; rows: string[][] }[];
  files: {
    [F in keyof typeof schemas]?: {
      mode: Mode;
      rows: (z.output<(typeof schemas)[F]> & Metadata)[];
    };
  };
};

export type SupportedFile = keyof typeof schemas;
export const references: Record<SupportedFile, Record<string, DataFilename>> = {
  "classResources.csv": { classSourcedId: "classes.csv", resourceSourcedId: "resources.csv" },
  "courseResources.csv": { courseSourcedId: "courses.csv", resourceSourcedId: "resources.csv" },
  "userResources.csv": {
    userSourcedId: "users.csv",
    orgSourcedId: "orgs.csv",
    classSourcedId: "classes.csv",
    resourceSourcedId: "resources.csv"
  },
  "resources.csv": {},
  "enrollments.csv": {
    classSourcedId: "classes.csv",
    schoolSourcedId: "orgs.csv",
    userSourcedId: "users.csv"
  },
  "academicSessions.csv": { parentSourcedId: "academicSessions.csv" },
  "courses.csv": {
    schoolYearSourcedId: "academicSessions.csv",
    orgSourcedId: "orgs.csv"
  },
  "classes.csv": {
    courseSourcedId: "courses.csv",
    schoolSourcedId: "orgs.csv",
    termSourcedIds: "academicSessions.csv"
  },
  "scoreScales.csv": {
    orgSourcedId: "orgs.csv",
    courseSourcedId: "courses.csv",
    classSourcedId: "classes.csv"
  },
  "lineItemScoreScales.csv": { lineItemSourcedId: "lineItems.csv", scoreScaleSourcedId: "scoreScales.csv" },
  "resultScoreScales.csv": { resultSourcedId: "results.csv", scoreScaleSourcedId: "scoreScales.csv" },
  "lineItemLearningObjectiveIds.csv": { lineItemSourcedId: "lineItems.csv" },
  "resultLearningObjectiveIds.csv": { resultSourcedId: "results.csv" },
  "categories.csv": {},
  "lineItems.csv": {
    classSourcedId: "classes.csv",
    categorySourcedId: "categories.csv",
    academicSessionSourcedId: "academicSessions.csv",
    schoolSourcedId: "orgs.csv"
  },
  "results.csv": {
    lineItemSourcedId: "lineItems.csv",
    studentSourcedId: "users.csv",
    classSourcedId: "classes.csv"
  },
  "users.csv": { agentSourcedIds: "users.csv", primaryOrgSourcedId: "orgs.csv" },
  "roles.csv": {
    userSourcedId: "users.csv",
    orgSourcedId: "orgs.csv",
    userProfileSourcedId: "userProfiles.csv"
  },
  "userProfiles.csv": { userSourcedId: "users.csv" },
  "demographics.csv": { sourcedId: "users.csv" },
  "orgs.csv": { parentSourcedId: "orgs.csv" }
};

export type AuthoredFileSet = {
  manifest?: Pick<CsvManifest, "source.systemName" | "source.systemCode">;
  files: {
    [F in SupportedFile]?: {
      mode: Mode;
      rows: readonly (z.input<(typeof schemas)[F]> & Metadata)[];
    };
  };
};
