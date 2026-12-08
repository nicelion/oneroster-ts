import { z } from "zod";
import type { Guid, SourcedId } from "./types.js";

const oneRosterIdPattern = /^[A-Za-z0-9._/@-]+$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const yearPattern = /^\d{4}$/;
const dateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

/** Zod schema for OneRoster sourcedId values, branded as SourcedId. */
export const sourcedIdSchema = z
  .string()
  .min(1)
  .max(255)
  .regex(oneRosterIdPattern, "sourcedId must be CSV-safe")
  .transform((value) => value as SourcedId);

/** Zod schema for GUID-style identifiers, branded as Guid. */
export const guidSchema = sourcedIdSchema.transform(
  (value) => value as unknown as Guid,
);

const csvString = z.string();
const optionalCsvString = z.string();
const csvListSchema = z
  .union([z.string(), z.array(z.string())])
  .transform((value) => (Array.isArray(value) ? value : splitListCell(value)));
const sourcedIdListSchema = csvListSchema
  .refine(
    (value) =>
      value.every((part) => oneRosterIdPattern.test(part) && part.length > 0),
    "must be a comma-separated sourcedId list",
  )
  .transform((value) => value as SourcedId[]);
const requiredSourcedIdListSchema = sourcedIdListSchema.refine(
  (value) => value.length > 0,
  {
    message: "must include at least one sourcedId",
  },
);

/** Optional metadata object used by row schemas even though metadata columns are not emitted yet. */
export const metadataSchema = z.record(z.string(), z.string()).optional();

/** OneRoster row status values. Bulk rows use the blank value. */
export const statusSchema = z.enum(["", "active", "tobedeleted"]);

/** Academic session categories supported by OneRoster. */
export const academicSessionTypeSchema = z.enum([
  "gradingPeriod",
  "semester",
  "schoolYear",
  "term",
]);

/** Organization types supported by OneRoster orgs.csv. */
export const orgTypeSchema = z.enum([
  "department",
  "school",
  "district",
  "local",
  "state",
  "national",
]);

/** Class section types supported by OneRoster classes.csv. */
export const classTypeSchema = z.enum(["homeroom", "scheduled"]);

/** Boolean-style enabledUser values as represented in OneRoster CSV. */
export const enabledUserSchema = z.enum(["true", "false"]);

/** Legacy users.csv role values supported by OneRoster. */
export const userRoleSchema = z.enum([
  "administrator",
  "aide",
  "guardian",
  "parent",
  "proctor",
  "relative",
  "student",
  "teacher",
]);

/** Whether a roles.csv assignment is primary or secondary for the user/org. */
export const roleTypeSchema = z.enum(["primary", "secondary"]);

/** Role values supported by OneRoster roles.csv. */
export const roleRoleSchema = z.enum([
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
  "teacher",
]);

/** Class enrollment role values supported by OneRoster enrollments.csv. */
export const enrollmentRoleSchema = z.enum([
  "administrator",
  "aide",
  "proctor",
  "student",
  "teacher",
]);

/** Primary-teacher marker values as represented in OneRoster enrollments.csv. */
export const enrollmentPrimarySchema = z.enum(["", "true", "false"]);

/** All manifest property names supported by this package. */
export const allOneRosterManifestProperties = [
  "manifest.version",
  "oneroster.version",
  "file.academicSessions",
  "file.categories",
  "file.classes",
  "file.classResources",
  "file.courses",
  "file.courseResources",
  "file.demographics",
  "file.enrollments",
  "file.lineItems",
  "file.orgs",
  "file.resources",
  "file.results",
  "file.resultStatuses",
  "file.roles",
  "file.users",
  "file.userProfiles",
  "file.componentResources",
  "source.systemName",
  "source.systemCode",
] as const;

export const manifestPropertyNameSchema = z.enum(
  allOneRosterManifestProperties,
);

/** Schema for manifest.csv rows. */
export const manifestRowSchema = z.object({
  /** Manifest property being declared, such as a file presence flag or source metadata key. */
  propertyName: manifestPropertyNameSchema,
  /** Value for the manifest property; file rows use values such as bulk, delta, or absent. */
  value: z.string(),
});

/** Schema for academicSessions.csv rows. */
export const academicSessionRowSchema = z.object({
  /** Stable unique identifier for this academic session. */
  sourcedId: sourcedIdSchema,
  /** Record state for delta processing; blank for bulk exports. */
  status: statusSchema,
  /** Timestamp for the last change in delta exports; blank for bulk exports. */
  dateLastModified: z.union([z.literal(""), z.string().regex(dateTimePattern)]),
  /** Human-readable session name, such as 2025-2026 or Fall Term. */
  title: csvString.min(1),
  /** OneRoster academic session category. */
  type: academicSessionTypeSchema,
  /** First calendar date included in the academic session. */
  startDate: z.string().regex(datePattern),
  /** Last calendar date included in the academic session. */
  endDate: z.string().regex(datePattern),
  /** Parent academic session sourcedId, such as a term pointing to its school year. */
  parentSourcedId: z.union([z.literal(""), sourcedIdSchema]),
  /** Four-digit school year associated with the session. */
  schoolYear: z.string().regex(yearPattern),
  /** Optional extension metadata for profile-specific values. */
  metadata: metadataSchema,
});

/** Schema for orgs.csv rows. */
export const orgRowSchema = z.object({
  /** Stable unique identifier for this organization. */
  sourcedId: sourcedIdSchema,
  /** Record state for delta processing; blank for bulk exports. */
  status: statusSchema,
  /** Timestamp for the last change in delta exports; blank for bulk exports. */
  dateLastModified: z.union([z.literal(""), z.string().regex(dateTimePattern)]),
  /** Human-readable organization name. */
  name: csvString.min(1),
  /** OneRoster organization type, commonly district or school for rostering. */
  type: orgTypeSchema,
  /** Optional local organization identifier assigned by the source system. */
  identifier: optionalCsvString,
  /** Parent organization sourcedId, such as a school pointing to its district. */
  parentSourcedId: z.union([z.literal(""), sourcedIdSchema]),
  /** Optional extension metadata for profile-specific values. */
  metadata: metadataSchema,
});

/** Schema for courses.csv rows. */
export const courseRowSchema = z.object({
  /** Stable unique identifier for this course. */
  sourcedId: sourcedIdSchema,
  /** Record state for delta processing; blank for bulk exports. */
  status: statusSchema,
  /** Timestamp for the last change in delta exports; blank for bulk exports. */
  dateLastModified: z.union([z.literal(""), z.string().regex(dateTimePattern)]),
  /** sourcedId of the school-year academic session for this course. */
  schoolYearSourcedId: sourcedIdSchema,
  /** Human-readable course title. */
  title: csvString.min(1),
  /** Optional course code used by the source system or school. */
  courseCode: optionalCsvString,
  /** Grade levels associated with this course. */
  grades: csvListSchema,
  /** Organization sourcedId that owns or offers this course. */
  orgSourcedId: sourcedIdSchema,
  /** Subject names associated with this course. */
  subjects: csvListSchema,
  /** Subject codes associated with this course. */
  subjectCodes: csvListSchema,
  /** Optional extension metadata for profile-specific values. */
  metadata: metadataSchema,
});

/** Schema for classes.csv rows. */
export const classRowSchema = z.object({
  /** Stable unique identifier for this class section. */
  sourcedId: sourcedIdSchema,
  /** Record state for delta processing; blank for bulk exports. */
  status: statusSchema,
  /** Timestamp for the last change in delta exports; blank for bulk exports. */
  dateLastModified: z.union([z.literal(""), z.string().regex(dateTimePattern)]),
  /** Human-readable class section title. */
  title: csvString.min(1),
  /** Grade levels associated with this class. */
  grades: csvListSchema,
  /** sourcedId of the course this class section belongs to. */
  courseSourcedId: sourcedIdSchema,
  /** Optional local class code or section code. */
  classCode: optionalCsvString,
  /** OneRoster class type, such as scheduled or homeroom. */
  classType: classTypeSchema,
  /** Optional physical or virtual location for the class. */
  location: optionalCsvString,
  /** sourcedId of the school organization where this class is offered. */
  schoolSourcedId: sourcedIdSchema,
  /** Academic session sourcedIds, such as terms, in which this class runs. */
  termSourcedIds: requiredSourcedIdListSchema,
  /** Subject names associated with this class. */
  subjects: csvListSchema,
  /** Subject codes associated with this class. */
  subjectCodes: csvListSchema,
  /** Timetable periods associated with this class. */
  periods: csvListSchema,
  /** Optional extension metadata for profile-specific values. */
  metadata: metadataSchema,
});

/** Schema for users.csv rows. */
export const userRowSchema = z.object({
  /** Stable unique identifier for this user account/person record. */
  sourcedId: sourcedIdSchema,
  /** Record state for delta processing; blank for bulk exports. */
  status: statusSchema,
  /** Timestamp for the last change in delta exports; blank for bulk exports. */
  dateLastModified: z.union([z.literal(""), z.string().regex(dateTimePattern)]),
  /** Whether the user account is enabled for access. */
  enabledUser: enabledUserSchema,
  /** Organization sourcedIds associated with the user. */
  orgSourcedIds: requiredSourcedIdListSchema,
  /** Primary legacy user role in the rostering context. */
  role: userRoleSchema,
  /** Login username for the user. */
  username: csvString.min(1),
  /** Optional external user identifiers supplied by the source system. */
  userIds: csvListSchema,
  /** User given/first name. */
  givenName: csvString.min(1),
  /** User family/last name. */
  familyName: csvString.min(1),
  /** Optional user middle name. */
  middleName: optionalCsvString,
  /** Optional local identifier for the user. */
  identifier: optionalCsvString,
  /** Optional user email address. */
  email: z.union([z.literal(""), z.string().email()]),
  /** Optional SMS address or SMS-capable contact value. */
  sms: optionalCsvString,
  /** Optional phone number. */
  phone: optionalCsvString,
  /** Related user sourcedIds, commonly parent/guardian links for students. */
  agentSourcedIds: sourcedIdListSchema,
  /** Grade levels associated with the user, commonly populated for students. */
  grades: csvListSchema,
  /** Optional password value when provided by the source system. */
  password: optionalCsvString,
  /** Optional extension metadata for profile-specific values. */
  metadata: metadataSchema,
});

/** Schema for roles.csv rows. */
export const roleRowSchema = z.object({
  /** Stable unique identifier for this user-role assignment. */
  sourcedId: sourcedIdSchema,
  /** Record state for delta processing; blank for bulk exports. */
  status: statusSchema,
  /** Timestamp for the last change in delta exports; blank for bulk exports. */
  dateLastModified: z.union([z.literal(""), z.string().regex(dateTimePattern)]),
  /** sourcedId of the user receiving this role assignment. */
  userSourcedId: sourcedIdSchema,
  /** Whether this role is the user's primary or secondary role for the organization. */
  roleType: roleTypeSchema,
  /** OneRoster role assigned to the user for the organization. */
  role: roleRoleSchema,
  /** Optional first date the role assignment is active. */
  beginDate: z.union([z.literal(""), z.string().regex(datePattern)]),
  /** Optional last date the role assignment is active. */
  endDate: z.union([z.literal(""), z.string().regex(datePattern)]),
  /** sourcedId of the organization where this role applies. */
  orgSourcedId: sourcedIdSchema,
  /** Optional reference to a user profile associated with this role. */
  userProfile: optionalCsvString,
  /** Optional extension metadata for profile-specific values. */
  metadata: metadataSchema,
});

/** Schema for enrollments.csv rows. */
export const enrollmentRowSchema = z.object({
  /** Stable unique identifier for this class enrollment. */
  sourcedId: sourcedIdSchema,
  /** Record state for delta processing; blank for bulk exports. */
  status: statusSchema,
  /** Timestamp for the last change in delta exports; blank for bulk exports. */
  dateLastModified: z.union([z.literal(""), z.string().regex(dateTimePattern)]),
  /** sourcedId of the class section for this enrollment. */
  classSourcedId: sourcedIdSchema,
  /** sourcedId of the school organization for this enrollment. */
  schoolSourcedId: sourcedIdSchema,
  /** sourcedId of the user enrolled in or assigned to the class. */
  userSourcedId: sourcedIdSchema,
  /** User role within this class enrollment. */
  role: enrollmentRoleSchema,
  /** Indicates whether this is the primary teacher enrollment when applicable. */
  primary: enrollmentPrimarySchema,
  /** Optional first date the enrollment is active. */
  beginDate: z.union([z.literal(""), z.string().regex(datePattern)]),
  /** Optional last date the enrollment is active. */
  endDate: z.union([z.literal(""), z.string().regex(datePattern)]),
  /** Optional extension metadata for profile-specific values. */
  metadata: metadataSchema,
});

/** Type for a manifest.csv row. */
export type ManifestRow = z.infer<typeof manifestRowSchema>;

/** Literal union of supported manifest property names. */
export type ManifestPropertyName = z.infer<typeof manifestPropertyNameSchema>;

/** OneRoster row status value; blank is used for bulk exports. */
export type Status = z.infer<typeof statusSchema>;

/** OneRoster academic session type, such as schoolYear, term, semester, or gradingPeriod. */
export type AcademicSessionType = z.infer<typeof academicSessionTypeSchema>;

/** OneRoster organization type, such as district or school. */
export type OrgType = z.infer<typeof orgTypeSchema>;

/** OneRoster class section type, such as scheduled or homeroom. */
export type ClassType = z.infer<typeof classTypeSchema>;

/** String boolean value used by users.csv enabledUser. */
export type EnabledUser = z.infer<typeof enabledUserSchema>;

/** Legacy role value used on users.csv rows. */
export type UserRole = z.infer<typeof userRoleSchema>;

/** Primary or secondary role assignment marker used by roles.csv. */
export type RoleType = z.infer<typeof roleTypeSchema>;

/** Role value used on roles.csv rows. */
export type RoleRole = z.infer<typeof roleRoleSchema>;

/** Role value used on enrollments.csv rows. */
export type EnrollmentRole = z.infer<typeof enrollmentRoleSchema>;

/** Primary-teacher marker value used on enrollments.csv rows. */
export type EnrollmentPrimary = z.infer<typeof enrollmentPrimarySchema>;

/** Type for an academicSessions.csv row. */
export type AcademicSessionRow = z.infer<typeof academicSessionRowSchema>;

/** Type for an orgs.csv row. */
export type OrgRow = z.infer<typeof orgRowSchema>;

/** Type for a courses.csv row. */
export type CourseRow = z.infer<typeof courseRowSchema>;

/** Type for a classes.csv row. */
export type ClassRow = z.infer<typeof classRowSchema>;

/** Type for a users.csv row. */
export type UserRow = z.infer<typeof userRowSchema>;

/** Type for a roles.csv row. */
export type RoleRow = z.infer<typeof roleRowSchema>;

/** Type for an enrollments.csv row. */
export type EnrollmentRow = z.infer<typeof enrollmentRowSchema>;

/** In-memory representation of the supported OneRoster rostering CSV package. */
export interface OneRosterDataset {
  manifest: ManifestRow[];
  academicSessions: AcademicSessionRow[];
  orgs: OrgRow[];
  courses: CourseRow[];
  classes: ClassRow[];
  users: UserRow[];
  roles: RoleRow[];
  enrollments: EnrollmentRow[];
}

function splitListCell(value: string): string[] {
  return value === "" ? [] : value.split(",").map((part) => part.trim());
}
