import type { IdAllocator, IdKind } from "./identity.js";
import type { ResolvedDistrictConfig } from "./config.js";
import { Faker, en } from "@faker-js/faker";
import type { AuthoredFileSet, Mode } from "@nicelion/oneroster-ts";

type Row<F extends keyof AuthoredFileSet["files"]> = NonNullable<AuthoredFileSet["files"][F]>["rows"][number];
type AcademicSessionRow = Row<"academicSessions.csv">;
type OrgRow = Row<"orgs.csv">;
type UserRow = Row<"users.csv">;
type RoleRow = Row<"roles.csv">;
type CourseRow = Row<"courses.csv">;
type ClassRow = Row<"classes.csv">;
type EnrollmentRow = Row<"enrollments.csv">;

/**
 * Options for {@link generateOneRosterFileSet}. All settings are optional.
 *
 * District and school names set minimum sizes. The generator fills any remaining
 * places using the requested counts. When both school lists contain an entry at
 * the same index, `schoolDefaults` takes precedence. See [generation](/generator)
 * for an example that also publishes a ZIP.
 *
 * @example
 * ```ts
 * import { generateOneRosterFileSet, type OneRosterGeneratorConfig } from "@nicelion/oneroster-generator";
 *
 * const config: OneRosterGeneratorConfig = {
 *   seed: 17,
 *   districtNames: ["Lake District"],
 *   schoolNames: ["East", "West"],
 *   counts: { studentsPerSchool: 5 },
 *   idPrefixes: { student: "pupil" }
 * };
 * const roster = generateOneRosterFileSet(config);
 * console.log(roster.files["orgs.csv"]?.rows.length); // 3
 * ```
 */
export interface OneRosterGeneratorConfig {
  /**
   * Defaults to `bulk`. In `delta` mode every selected row is `active` with
   * `dateLastModified` fixed at `2026-01-01T00:00:00.000Z`. No previous roster is compared.
   */
  mode?: Mode;
  /** Faker seed used to make generated data reproducible. Defaults to 42. */
  seed?: number;
  /**
   * Select files after ID allocation. Omit to include every nonempty generated file.
   * An empty list selects no data files. The writer still creates the manifest.
   */
  files?: GeneratedDataFile[];
  /** Global targets. Missing keys use {@link GeneratorCounts} defaults. School overrides apply last. */
  counts?: Partial<GeneratorCounts>;
  /** District defaults used before districtNames, including optional fixed sourcedIds. */
  districtDefaults?: DistrictGeneratorDefaults[];
  /** Additional district names after `districtDefaults`. Exact duplicate names share one district. */
  districtNames?: string[];
  /** School names to use before falling back to faker-generated names. */
  schoolNames?: string[];
  /** Per-school overrides in generation order. Each entry describes one school. */
  schoolDefaults?: SchoolGeneratorDefaults[];
  /**
   * Academic year and term. Dates use YYYY-MM-DD. Set all boundaries when changing
   * years because each omitted field keeps its own default.
   */
  schoolYear?: {
    /** School year display title. Defaults to `2025-2026`. */
    title?: string;
    /** Four-digit year used in the session rows and IDs. Defaults to `2026`. */
    year?: string;
    /** School year start date. Defaults to `2025-08-01`. */
    startDate?: string;
    /** School year end date. Defaults to `2026-06-30`. */
    endDate?: string;
    /** Display title of the term shared by all classes. Defaults to `Fall Term`. */
    termTitle?: string;
    /** Term start date. Defaults to `2025-08-01`. */
    termStartDate?: string;
    /** Term end date. Defaults to `2025-12-20`. */
    termEndDate?: string;
  };
  /**
   * Prefixes for generated IDs. Keys are `district`, `school`, `student`, `teacher`, `admin`,
   * `parent`, `course`, `class`, `enrollment`, `role`, `schoolYear`, and `term`. Each
   * defaults to its key. For example, `{ student: "pupil" }` starts with `pupil-1`.
   */
  idPrefixes?: Partial<IdPrefixes>;
  /**
   * Grades assigned in rotation to students and listed on courses and classes.
   * Defaults to `["09", "10", "11", "12"]`.
   */
  gradeBands?: string[];
  /** Course titles to cycle through when creating courses at each school. */
  courseNames?: string[];
  /** Publisher name for the manifest’s `source.systemName` property. */
  systemName?: string;
  /** Publisher code for the manifest’s `source.systemCode` property. */
  systemCode?: string;
}

type GeneratedKind = "academicSessions" | "orgs" | "users" | "roles" | "courses" | "classes" | "enrollments";

/**
 * Selector for one of the seven files produced by the synthetic roster generator.
 *
 * Use `academicSessions`, `orgs`, `users`, `roles`, `courses`, `classes`, or `enrollments`
 * with or without the `.csv` suffix. Selection preserves generated IDs but does
 * not automatically include related files. A partial bulk roster may fail validation.
 *
 * @example
 * ```ts
 * import { generateOneRosterFileSet, type GeneratedDataFile } from "@nicelion/oneroster-generator";
 *
 * const files: GeneratedDataFile[] = ["users", "enrollments.csv"];
 * const changes = generateOneRosterFileSet({ mode: "delta", files });
 * console.log(Object.keys(changes.files)); // ["users.csv", "enrollments.csv"]
 * ```
 */
export type GeneratedDataFile = GeneratedKind | `${GeneratedKind}.csv`;

/**
 * Global targets for the size of the synthetic roster.
 *
 * Pass a partial object in {@link OneRosterGeneratorConfig} to override individual defaults.
 * Use nonnegative integers. Each student joins every class at their school.
 * If teachers are available, each class also gets one primary teacher in rotation.
 *
 * @example
 * ```ts
 * import { generateOneRosterFileSet, type GeneratorCounts } from "@nicelion/oneroster-generator";
 *
 * const counts: Partial<GeneratorCounts> = {
 *   schoolsPerDistrict: 1, studentsPerSchool: 3, teachersPerSchool: 1,
 *   coursesPerSchool: 1, classesPerSchool: 2
 * };
 * const files = generateOneRosterFileSet({ counts }).files;
 * console.log(files["enrollments.csv"]?.rows.length); // 2 × (3 students + 1 teacher) = 8
 * ```
 */
export interface GeneratorCounts {
  /** Target number of districts. Defaults to 1. */
  districts: number;
  /** Target number of schools per district. Defaults to 2. */
  schoolsPerDistrict: number;
  /** Number of students at each school. Defaults to 100. */
  studentsPerSchool: number;
  /** Number of teachers at each school. Defaults to 10. */
  teachersPerSchool: number;
  /** Number of administrators at each school. Defaults to 2. */
  adminsPerSchool: number;
  /** Number of parent records per student. Defaults to 2. */
  parentsPerStudent: number;
  /** Number of courses at each school. Defaults to 6. */
  coursesPerSchool: number;
  /**
   * Section target, distributed across courses. Defaults to 12. No courses means
   * no classes. Explicit `sectionsPerCourse` values can change the total.
   */
  classesPerSchool: number;
}

/**
 * The six counts a school can override independently of the district.
 *
 * Set any subset of the per-school user, parent, course, and class counts in
 * {@link SchoolGeneratorDefaults}. Omitted values inherit the global settings.
 *
 * @example
 * ```ts
 * import type { SchoolCounts, SchoolGeneratorDefaults } from "@nicelion/oneroster-generator";
 *
 * const counts: Partial<SchoolCounts> = { studentsPerSchool: 20, parentsPerStudent: 0 };
 * const school: SchoolGeneratorDefaults = { name: "East", counts };
 * ```
 */
export type SchoolCounts = Omit<GeneratorCounts, "districts" | "schoolsPerDistrict">;

/**
 * A named district with an optional fixed organization ID.
 *
 * Schools use `districtName` to select this district. Repeated names refer to one
 * district. The first explicit ID for that name wins. Keep IDs unique across schools
 * and districts because both appear in `orgs.csv`.
 *
 * @example
 * ```ts
 * import { generateOneRosterFileSet, type DistrictGeneratorDefaults } from "@nicelion/oneroster-generator";
 *
 * const district: DistrictGeneratorDefaults = { name: "Lake", sourcedId: "001" };
 * const roster = generateOneRosterFileSet({
 *   districtDefaults: [district],
 *   schoolDefaults: [{ name: "East", districtName: "Lake" }],
 *   counts: { schoolsPerDistrict: 1 }
 * });
 * console.log(roster.files["orgs.csv"]?.rows[1]?.parentSourcedId); // 001
 * ```
 */
export interface DistrictGeneratorDefaults {
  /** District name to write into orgs.csv. */
  name: string;
  /** Fixed district sourcedId to use instead of the generated district prefix and ordinal. */
  sourcedId?: string;
}

/**
 * Settings for a single school, applied after the global generation settings.
 *
 * The course arrays use zero-based course order. The course count determines
 * how many courses are created, even if fewer titles are provided.
 *
 * @example
 * ```ts
 * import { generateOneRosterFileSet, type SchoolGeneratorDefaults } from "@nicelion/oneroster-generator";
 *
 * const east: SchoolGeneratorDefaults = {
 *   name: "East",
 *   counts: { coursesPerSchool: 2 },
 *   courseNames: ["Science", "Art"],
 *   sectionsPerCourse: [2, 1]
 * };
 * const roster = generateOneRosterFileSet({
 *   counts: { schoolsPerDistrict: 1 },
 *   schoolDefaults: [east]
 * });
 * console.log(roster.files["classes.csv"]?.rows.length); // 3
 * ```
 */
export interface SchoolGeneratorDefaults {
  /** School name to write into orgs.csv. */
  name?: string;
  /** Fixed school sourcedId to use instead of the generated school prefix and ordinal. */
  sourcedId?: string;
  /**
   * Parent district name. A new name creates a district. If omitted, schools
   * are assigned to districts in rotation.
   */
  districtName?: string;
  /** Email domain for the school's users. Defaults to `example.edu`. */
  domain?: string;
  /** Count overrides for this school only. */
  counts?: Partial<SchoolCounts>;
  /** Grade bands for generated students, courses, and classes at this school. */
  gradeBands?: string[];
  /** Course names to cycle through for this school. */
  courseNames?: string[];
  /** Optional subject lists by course index. Missing entries use the course title. */
  subjectsPerCourse?: (string[] | undefined)[];
  /**
   * Replace each course's share of `classesPerSchool`. Use 0 to skip the course
   * or `undefined` to retain its original share. The other shares are unchanged.
   */
  sectionsPerCourse?: (number | undefined)[];
}

interface IdPrefixes {
  district: string;
  school: string;
  student: string;
  teacher: string;
  admin: string;
  parent: string;
  course: string;
  class: string;
  enrollment: string;
  role: string;
  schoolYear: string;
  term: string;
}

type RowStatus = "active" | undefined;

interface GeneratedSchool {
  sourcedId: string;
  name: string;
  districtId: string;
  domain?: string;
  counts: SchoolCounts;
  gradeBands: string[];
  courseNames: string[];
  subjectsPerCourse?: (string[] | undefined)[];
  sectionsPerCourse?: (number | undefined)[];
  students: UserRow[];
  teachers: UserRow[];
  courses: CourseRow[];
}

interface DistrictPlan {
  name: string;
  sourcedId?: string;
}

const defaultCounts: GeneratorCounts = {
  districts: 1,
  schoolsPerDistrict: 2,
  studentsPerSchool: 100,
  teachersPerSchool: 10,
  adminsPerSchool: 2,
  parentsPerStudent: 2,
  coursesPerSchool: 6,
  classesPerSchool: 12
};

export const defaultPrefixes: IdPrefixes = {
  district: "district",
  school: "school",
  student: "student",
  teacher: "teacher",
  admin: "admin",
  parent: "parent",
  course: "course",
  class: "class",
  enrollment: "enrollment",
  role: "role",
  schoolYear: "schoolYear",
  term: "term"
};

const defaultCourseNames = [
  "English Language Arts",
  "Mathematics",
  "Science",
  "Social Studies",
  "Computer Science",
  "Visual Arts",
  "Physical Education",
  "World Languages"
];

/**
 * Generate a repeatable synthetic Rostering file set for validation or publication.
 *
 * The default is one district with two schools. Generation allocates IDs before
 * selecting files. To reproduce a roster, reuse the same seed, settings, and package
 * version. Changing counts can shift ordinal IDs. A generated delta marks all
 * selected records active and does not compute changes from an earlier roster.
 *
 * @param config - Optional district, school, calendar, count, mode, and file settings.
 * @returns An {@link AuthoredFileSet} with nonempty selected files and optional
 * publisher metadata. Call `validate` or `write` to check custom IDs, dates, and references.
 * @throws Error if a file selector is unsupported.
 * @example
 * ```ts
 * import { createOneRoster } from "@nicelion/oneroster-ts";
 * import { generateOneRosterFileSet } from "@nicelion/oneroster-generator";
 *
 * const roster = generateOneRosterFileSet({ seed: 42, schoolNames: ["East", "West"] });
 * const zip = createOneRoster({ version: "1.2" }).write(roster, "zip");
 * if (!zip.valid) throw new Error(JSON.stringify(zip.diagnostics));
 * console.log(zip.data.byteLength);
 * ```
 */
export function generateOneRosterFileSet(config: OneRosterGeneratorConfig = {}): AuthoredFileSet {
  return buildRoster(config);
}

export type UserAddress = (schoolIndex: number, role: string, firstName: string, lastName: string, sourcedId: string) => Pick<UserRow, "username" | "email">;

export function buildRoster(config: OneRosterGeneratorConfig, fixedDistrictId?: string, generation?: { address: UserAddress; ids: IdAllocator; plan: ResolvedDistrictConfig; path: string }): AuthoredFileSet {
  const counts = { ...defaultCounts, ...config.counts };
  const prefixes = { ...defaultPrefixes, ...config.idPrefixes };
  const mode = config.mode ?? "bulk";
  const seed = config.seed ?? 42;
  const now = "2026-01-01T00:00:00.000Z";
  const status: RowStatus = mode === "bulk" ? undefined : "active";
  const dateLastModified = mode === "bulk" ? undefined : now;

  const faker = new Faker({ locale: [en], seed });

  const schoolYearTitle = config.schoolYear?.title ?? "2025-2026";
  const schoolYear = config.schoolYear?.year ?? "2026";
  function allocate(kind: IdKind, fallback: string, schoolIndex?: number) {
    if (!generation) return fallback;
    const { ids, plan, path } = generation;
    const school = schoolIndex === undefined ? undefined : plan.schools[schoolIndex];
    const scope = school?.idFormats?.[kind] && school.idFormats[kind] !== plan.idFormats?.[kind]
      ? `schools[${schoolIndex}].` : "";
    return ids.allocate(kind, fallback, {
      seed, year: schoolYear, idFormats: school?.idFormats ?? plan.idFormats,
      districtAbbreviation: plan.district?.abbreviation,
      schoolAbbreviation: school?.abbreviation,
      path: path + scope + "idFormats." + kind
    });
  }
  const schoolYearId = allocate("schoolYear", `${prefixes.schoolYear}-${schoolYear}`);
  const terms = generation?.plan.calendar.terms ?? [{
    title: config.schoolYear?.termTitle ?? "Fall Term",
    startDate: config.schoolYear?.termStartDate ?? "2025-08-01",
    endDate: config.schoolYear?.termEndDate ?? "2025-12-20"
  }];
  const termIds = new Map(terms.map(({ title }, index) =>
    [title, allocate("term", `${prefixes.term}-${schoolYear}-${index === 0 ? "fall" : index + 1}`)]
  ));
  const gradeBands = config.gradeBands ?? ["09", "10", "11", "12"];
  const courseNames = config.courseNames ?? defaultCourseNames;
  const schoolDefaults = config.schoolDefaults ?? [];
  const districtPlans = buildDistrictPlans(
    config.districtDefaults ?? [],
    config.districtNames ?? [],
    schoolDefaults
  );

  const namedSchoolCount = Math.max(config.schoolNames?.length ?? 0, schoolDefaults.length);

  // Counts are targets, while named entities are minimums. This lets a config list
  // two real schools even when counts omit districts/schools entirely.
  const totalDistricts = Math.max(counts.districts, districtPlans.length, namedSchoolCount > 0 ? 1 : 0);
  const totalSchools = Math.max(totalDistricts * counts.schoolsPerDistrict, namedSchoolCount);

  const academicSessions: AcademicSessionRow[] = [
    {
      sourcedId: schoolYearId,
      status,
      dateLastModified,
      title: schoolYearTitle,
      type: "schoolYear",
      startDate: config.schoolYear?.startDate ?? "2025-08-01",
      endDate: config.schoolYear?.endDate ?? "2026-06-30",
      schoolYear
    },
    ...terms.map((term): AcademicSessionRow => ({
      ...term,
      sourcedId: termIds.get(term.title)!,
      status,
      dateLastModified,
      type: "term",
      parentSourcedId: schoolYearId,
      schoolYear
    }))
  ];

  const orgs: OrgRow[] = [];
  const users: UserRow[] = [];
  const roles: RoleRow[] = [];
  const courses: CourseRow[] = [];
  const classes: ClassRow[] = [];
  const enrollments: EnrollmentRow[] = [];
  const schools: GeneratedSchool[] = [];

  const districtIdByName = new Map<string, string>();
  const districtIds: string[] = [];

  // Districts are generated first so schoolDefaults can attach schools by name.
  for (let districtIndex = 0; districtIndex < totalDistricts; districtIndex += 1) {
    const districtOrdinal = districtIndex + 1;
    const districtPlan = districtPlans[districtIndex];
    const districtId = fixedDistrictId ?? districtPlan?.sourcedId ?? allocate("district", `${prefixes.district}-${districtOrdinal}`);
    const districtName = districtPlan?.name ?? `${faker.location.city()} Unified District`;
    districtIdByName.set(districtName, districtId);
    districtIds.push(districtId);
    orgs.push({
      sourcedId: districtId,
      status,
      dateLastModified,
      name: districtName,
      type: "district",
      identifier: `D-${districtOrdinal.toString().padStart(3, "0")}`
    });
  }

  // Build a school plan with per-school counts before generating users/classes.
  for (let schoolIndex = 0; schoolIndex < totalSchools; schoolIndex += 1) {
    const schoolDefault = schoolDefaults[schoolIndex];
    const schoolOrdinal = schoolIndex + 1;
    const schoolId = schoolDefault?.sourcedId ?? allocate("school", `${prefixes.school}-${schoolOrdinal}`, schoolIndex);
    const schoolName =
      schoolDefault?.name ?? config.schoolNames?.[schoolIndex] ?? `${faker.location.street()} School`;
    const districtId =
      (schoolDefault?.districtName ? districtIdByName.get(schoolDefault.districtName) : undefined) ??
      districtIds[schoolIndex % totalDistricts] ??
      allocate("district", `${prefixes.district}-${(schoolIndex % totalDistricts) + 1}`);
    const schoolCounts = resolveSchoolCounts(counts, schoolDefault?.counts);
    const school: GeneratedSchool = {
      sourcedId: schoolId,
      name: schoolName,
      districtId,
      domain: schoolDefault?.domain,
      counts: schoolCounts,
      gradeBands: schoolDefault?.gradeBands ?? gradeBands,
      courseNames: schoolDefault?.courseNames ?? courseNames,
      subjectsPerCourse: schoolDefault?.subjectsPerCourse,
      sectionsPerCourse: schoolDefault?.sectionsPerCourse,
      students: [],
      teachers: [],
      courses: []
    };
    schools.push(school);
    orgs.push({
      sourcedId: schoolId,
      status,
      dateLastModified,
      name: schoolName,
      type: "school",
      identifier: `S-${schoolOrdinal.toString().padStart(3, "0")}`,
      parentSourcedId: districtId
    });
  }

  let studentOrdinal = 0;
  let parentOrdinal = 0;
  let teacherOrdinal = 0;
  let adminOrdinal = 0;
  let courseOrdinal = 0;
  let classOrdinal = 0;

  // Global ordinals keep sourcedIds unique even when each school has custom counts.
  for (const [schoolIndex, school] of schools.entries()) {
    const schoolOrdinal = schoolIndex + 1;
    const roleId = (userId: string) => allocate("role", `${prefixes.role}-${userId}`, schoolIndex);

    for (let studentIndex = 0; studentIndex < school.counts.studentsPerSchool; studentIndex += 1) {
      studentOrdinal += 1;
      const studentId = allocate("student", `${prefixes.student}-${studentOrdinal}`, schoolIndex);
      const parentIds: string[] = [];

      for (let parentIndex = 0; parentIndex < school.counts.parentsPerStudent; parentIndex += 1) {
        parentOrdinal += 1;
        const parentId = allocate("parent", `${prefixes.parent}-${parentOrdinal}`, schoolIndex);
        parentIds.push(parentId);
        const parent = createUser(faker, {
          id: parentId,
          schoolIndex, role: "parent", address: generation?.address,
          orgId: school.sourcedId,
          domain: school.domain,
          status,
          dateLastModified,
          grade: "",
          agentSourcedIds: [studentId]
        });
        users.push(parent);
        roles.push(createRole(parentId, "parent", school.sourcedId, status, dateLastModified, roleId));
      }

      const grade = school.gradeBands[studentIndex % school.gradeBands.length] ?? "09";
      const student = createUser(faker, {
        id: studentId,
        schoolIndex, role: "student", address: generation?.address,
        orgId: school.sourcedId,
        domain: school.domain,
        status,
        dateLastModified,
        grade,
        agentSourcedIds: parentIds
      });
      school.students.push(student);
      users.push(student);
      roles.push(createRole(studentId, "student", school.sourcedId, status, dateLastModified, roleId));
    }

    for (let teacherIndex = 0; teacherIndex < school.counts.teachersPerSchool; teacherIndex += 1) {
      teacherOrdinal += 1;
      const teacherId = allocate("teacher", `${prefixes.teacher}-${teacherOrdinal}`, schoolIndex);
      const teacher = createUser(faker, {
        id: teacherId,
        schoolIndex, role: "teacher", address: generation?.address,
        orgId: school.sourcedId,
        domain: school.domain,
        status,
        dateLastModified,
        grade: "",
        agentSourcedIds: []
      });
      school.teachers.push(teacher);
      users.push(teacher);
      roles.push(createRole(teacherId, "teacher", school.sourcedId, status, dateLastModified, roleId));
    }

    for (let adminIndex = 0; adminIndex < school.counts.adminsPerSchool; adminIndex += 1) {
      adminOrdinal += 1;
      const adminId = allocate("admin", `${prefixes.admin}-${adminOrdinal}`, schoolIndex);
      const admin = createUser(faker, {
        id: adminId,
        schoolIndex, role: "siteAdministrator", address: generation?.address,
        orgId: school.sourcedId,
        domain: school.domain,
        status,
        dateLastModified,
        grade: "",
        agentSourcedIds: []
      });
      users.push(admin);
      roles.push(
        createRole(adminId, "siteAdministrator", school.sourcedId, status, dateLastModified, roleId)
      );
    }

    const plan = generation?.plan.schools[schoolOrdinal - 1];
    const courseTerms = new Map<CourseRow, string[]>();
    for (let courseIndex = 0; courseIndex < school.counts.coursesPerSchool; courseIndex += 1) {
      courseOrdinal += 1;
      const title = school.courseNames[courseIndex % school.courseNames.length] ?? `Course ${courseOrdinal}`;
      const courseId = allocate("course", `${prefixes.course}-${schoolOrdinal}-${courseIndex + 1}`, schoolIndex);
      const subjects = school.subjectsPerCourse?.[courseIndex] ?? [title];
      const course: CourseRow = {
        sourcedId: courseId,
        status,
        dateLastModified,
        schoolYearSourcedId: schoolYearId,
        title,
        courseCode: `C-${courseOrdinal.toString().padStart(3, "0")}`,
        grades: school.gradeBands,
        orgSourcedId: school.sourcedId,
        subjects: [...subjects],
        subjectCodes: subjects.map((_, index) => `SUB-${courseOrdinal}-${index + 1}`)
      };
      const choices = plan?.courses?.[courseIndex]?.terms ?? plan?.terms ?? [terms[0]!.title];
      courseTerms.set(course, choices.map(title => termIds.get(title)!));
      school.courses.push(course);
      courses.push(course);
    }

    let classIndex = 0;
    for (const course of coursesForClasses(school)) {
      classOrdinal += 1;
      const classId = allocate("class", `${prefixes.class}-${schoolOrdinal}-${classIndex + 1}`, schoolIndex);
      const classRow: ClassRow = {
        sourcedId: classId,
        status,
        dateLastModified,
        title: `${course.title} ${classIndex + 1}`,
        grades: course.grades,
        courseSourcedId: course.sourcedId,
        classCode: `CLS-${classOrdinal.toString().padStart(4, "0")}`,
        classType: "scheduled",
        location: `Room ${100 + classIndex}`,
        schoolSourcedId: school.sourcedId,
        termSourcedIds: [...courseTerms.get(course)!],
        subjects: course.subjects,
        subjectCodes: course.subjectCodes,
        periods: [`${(classIndex % 8) + 1}`]
      };
      classes.push(classRow);

      const teacher = school.teachers[classIndex % Math.max(school.teachers.length, 1)];
      if (teacher) {
        enrollments.push(
          createEnrollment(
            allocate("enrollment", `${prefixes.enrollment}-${classId}-${teacher.sourcedId}`, schoolIndex),
            classId,
            school.sourcedId,
            teacher.sourcedId,
            "teacher",
            true,
            status,
            dateLastModified
          )
        );
      }

      for (const student of school.students) {
        enrollments.push(
          createEnrollment(
            allocate("enrollment", `${prefixes.enrollment}-${classId}-${student.sourcedId}`, schoolIndex),
            classId,
            school.sourcedId,
            student.sourcedId,
            "student",
            undefined,
            status,
            dateLastModified
          )
        );
      }
      classIndex += 1;
    }
  }

  // Select only after generation so partial Deltas keep the full roster's IDs.
  const files: AuthoredFileSet["files"] = {
    "academicSessions.csv": { mode, rows: academicSessions },
    "orgs.csv": { mode, rows: orgs },
    "courses.csv": { mode, rows: courses },
    "classes.csv": { mode, rows: classes },
    "users.csv": { mode, rows: users },
    "roles.csv": { mode, rows: roles },
    "enrollments.csv": { mode, rows: enrollments }
  };
  const selected = config.files?.map((file) => {
    const name = file.endsWith(".csv") ? file : `${file}.csv`;
    if (!Object.hasOwn(files, name)) throw new Error(`Unsupported OneRoster generated file: ${file}`);
    return name;
  });
  return {
    manifest: { "source.systemName": config.systemName, "source.systemCode": config.systemCode },
    files: Object.fromEntries(
      Object.entries(files).filter(
        ([name, file]) => file.rows.length && (!selected || selected.includes(name))
      )
    )
  };
}

function* coursesForClasses(school: GeneratedSchool): Generator<CourseRow> {
  const totalCourses = school.courses.length;
  if (!totalCourses) return;

  const totalClasses = school.counts.classesPerSchool;
  if (!school.sectionsPerCourse?.some((sections, index) => index < totalCourses && sections !== undefined)) {
    for (let index = 0; index < totalClasses; index += 1) {
      const course = school.courses[index % totalCourses];
      if (course) yield course;
    }
    return;
  }

  // Keep the usual round-robin allocation for courses without a section count.
  const defaultSections = Math.floor(totalClasses / totalCourses);
  const extraSections = totalClasses % totalCourses;
  let remaining = school.courses
    .map((course, index) => ({
      course,
      sections: school.sectionsPerCourse?.[index] ?? defaultSections + Number(index < extraSections)
    }))
    .filter(({ sections }) => sections > 0);
  while (remaining.length) {
    for (const allocation of remaining) {
      yield allocation.course;
      allocation.sections -= 1;
    }
    remaining = remaining.filter(({ sections }) => sections > 0);
  }
}

function createUser(faker: Faker, input: {
  schoolIndex: number;
  role: string;
  address?: UserAddress;
  id: string;
  orgId: string;
  domain?: string;
  status: RowStatus;
  dateLastModified: string | undefined;
  grade: string;
  agentSourcedIds: string[];
}): UserRow {
  const givenName = faker.person.firstName();
  const familyName = faker.person.lastName();
  const address = input.address?.(input.schoolIndex, input.role, givenName, familyName, input.id);
  return {
    sourcedId: input.id,
    status: input.status,
    dateLastModified: input.dateLastModified,
    enabledUser: true,
    primaryOrgSourcedId: input.orgId,
    username: address?.username ?? `${givenName}.${familyName}.${input.id}`.toLowerCase(),
    userIds: [],
    givenName,
    familyName,
    identifier: input.id,
    email: address?.email ?? `${givenName}.${familyName}.${input.id}@${input.domain ?? "example.edu"}`.toLowerCase(),
    agentSourcedIds: input.agentSourcedIds,
    grades: input.grade ? [input.grade] : []
  };
}

function createRole(
  userSourcedId: string,
  role: RoleRow["role"],
  orgSourcedId: string,
  status: RowStatus,
  dateLastModified: string | undefined,
  roleId: (userId: string) => string
): RoleRow {
  return {
    sourcedId: roleId(userSourcedId),
    status,
    dateLastModified,
    userSourcedId,
    roleType: "primary",
    role,
    orgSourcedId
  };
}

function createEnrollment(
  sourcedId: string,
  classSourcedId: string,
  schoolSourcedId: string,
  userSourcedId: string,
  role: EnrollmentRow["role"],
  primary: EnrollmentRow["primary"],
  status: RowStatus,
  dateLastModified: string | undefined
): EnrollmentRow {
  return {
    sourcedId,
    status,
    dateLastModified,
    classSourcedId,
    schoolSourcedId,
    userSourcedId,
    role,
    primary
  };
}

function resolveSchoolCounts(counts: GeneratorCounts, overrides: Partial<SchoolCounts> = {}): SchoolCounts {
  return {
    studentsPerSchool: overrides.studentsPerSchool ?? counts.studentsPerSchool,
    teachersPerSchool: overrides.teachersPerSchool ?? counts.teachersPerSchool,
    adminsPerSchool: overrides.adminsPerSchool ?? counts.adminsPerSchool,
    parentsPerStudent: overrides.parentsPerStudent ?? counts.parentsPerStudent,
    coursesPerSchool: overrides.coursesPerSchool ?? counts.coursesPerSchool,
    classesPerSchool: overrides.classesPerSchool ?? counts.classesPerSchool
  };
}

function buildDistrictPlans(
  districtDefaults: DistrictGeneratorDefaults[],
  districtNames: string[],
  schoolDefaults: SchoolGeneratorDefaults[]
): DistrictPlan[] {
  const plans: DistrictPlan[] = [];
  const seen = new Set<string>();

  const addDistrict = (name: string, sourcedId?: string) => {
    const existing = plans.find((plan) => plan.name === name);
    if (existing) {
      existing.sourcedId ??= sourcedId;
      return;
    }

    if (!seen.has(name)) {
      seen.add(name);
      plans.push({ name, sourcedId });
    }
  };

  for (const districtDefault of districtDefaults) {
    addDistrict(districtDefault.name, districtDefault.sourcedId);
  }

  for (const districtName of districtNames) {
    addDistrict(districtName);
  }

  // A school default can name a district that was not listed globally. Add it
  // so the generated school always has a real parent org row to reference.
  for (const schoolDefault of schoolDefaults) {
    if (schoolDefault.districtName) {
      addDistrict(schoolDefault.districtName);
    }
  }

  return plans;
}
