import { academic } from "./academic.js";
import { z } from "zod";
import { standardFields, id, type DataFilename, type CsvManifest, type Mode } from "./common.js";
export * from "./common.js";

export const schemas = {
  ...academic,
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

type Metadata = { [key: `metadata.${string}`]: string | undefined };
export type ParsedFileSet = {
  manifest: CsvManifest;
  files: {
    [F in keyof typeof schemas]?: {
      mode: Mode;
      rows: (z.output<(typeof schemas)[F]> & Metadata)[];
    };
  };
};

export type SupportedFile = keyof typeof schemas;
export const references: Record<SupportedFile, Record<string, DataFilename>> = {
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
