import { z } from "zod";
import { id, standardFields } from "./common.js";
import type { CellCodec } from "./codec.js";

const required = z.string().min(1);
const optional = z.string().optional();
const date = z.iso.date().brand<"Date">().optional();
const extension = z.templateLiteral(["ext:", required]);
const externalId = z.object({
  type: z.string().regex(/^[^{}:,\r\ud800-\udfff]+$/u),
  id: z.string().regex(/^[^{},\r\ud800-\udfff]+$/u)
});

export const identitySchemas = {
  "users.csv": z.object({
    ...standardFields("users"),
    enabledUser: z.boolean(),
    username: required,
    userIds: z.array(externalId).default([]),
    givenName: required,
    familyName: required,
    middleName: optional,
    identifier: optional,
    email: optional,
    sms: optional,
    phone: optional,
    agentSourcedIds: z.array(id<"users">()).default([]),
    grades: z.array(z.string().regex(/^[^,\r\ud800-\udfff]+$/u)).default([]),
    password: optional,
    userMasterIdentifier: optional,
    preferredGivenName: optional,
    preferredMiddleName: optional,
    preferredFamilyName: optional,
    primaryOrgSourcedId: id<"orgs">().optional(),
    pronouns: optional
  }),
  "roles.csv": z
    .object({
      ...standardFields("roles"),
      userSourcedId: id<"users">(),
      roleType: z.enum(["primary", "secondary"]),
      role: z.union([
        z.enum([
          "aide",
          "counselor",
          "districtAdministrator",
          "guardian",
          "parent",
          "principal",
          "proctor",
          "relative",
          "siteAdministrator",
          "student",
          "systemAdministrator",
          "teacher"
        ]),
        extension
      ]),
      beginDate: date,
      endDate: date,
      orgSourcedId: id<"orgs">(),
      userProfileSourcedId: id<"userProfiles">().optional()
    })
    .refine(({ beginDate, endDate }) => !beginDate || !endDate || beginDate < endDate, { path: ["endDate"] }),
  "userProfiles.csv": z.object({
    ...standardFields("userProfiles"),
    userSourcedId: id<"users">(),
    profileType: required,
    vendorId: required,
    applicationId: optional,
    description: optional,
    credentialType: required,
    username: required,
    password: optional
  }),
  "demographics.csv": z.object({
    ...standardFields("users"),
    birthDate: date,
    sex: z.union([z.enum(["male", "female", "unspecified", "other"]), extension]).optional(),
    americanIndianOrAlaskaNative: z.boolean().optional(),
    asian: z.boolean().optional(),
    blackOrAfricanAmerican: z.boolean().optional(),
    nativeHawaiianOrOtherPacificIslander: z.boolean().optional(),
    white: z.boolean().optional(),
    demographicRaceTwoOrMoreRaces: z.boolean().optional(),
    hispanicOrLatinoEthnicity: z.boolean().optional(),
    countryOfBirthCode: optional,
    stateOfBirthAbbreviation: optional,
    cityOfBirth: optional,
    publicSchoolResidenceStatus: optional
  })
};

export const boolean: CellCodec = {
  decode: (raw) => (raw === "true" ? true : raw === "false" ? false : raw || undefined),
  encode: (value) => String(value ?? "")
};
const list: CellCodec = {
  decode: (raw) => (raw ? raw.split(",") : []),
  encode: (value) => (value as string[]).join(",")
};
const userIds: CellCodec = {
  decode: (raw) =>
    raw
      ? raw.split(",").map((item) => {
          const match = /^\{([^:]+):([\s\S]+)\}$/.exec(item);
          return match && { type: match[1], id: match[2] };
        })
      : [],
  encode: (value) =>
    (value as z.output<typeof externalId>[]).map(({ type, id }) => `{${type}:${id}}`).join(",")
};

export const identityCodecs = {
  "users.csv": { enabledUser: boolean, userIds, agentSourcedIds: list, grades: list },
  "roles.csv": {},
  "userProfiles.csv": {},
  "demographics.csv": {
    americanIndianOrAlaskaNative: boolean,
    asian: boolean,
    blackOrAfricanAmerican: boolean,
    nativeHawaiianOrOtherPacificIslander: boolean,
    white: boolean,
    demographicRaceTwoOrMoreRaces: boolean,
    hispanicOrLatinoEthnicity: boolean
  }
};
