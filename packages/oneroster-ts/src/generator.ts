import { faker } from "@faker-js/faker";
import type { AuthoredFileSet, Mode } from "./binding/index.js";

export { generateOneRosterDataset } from "./legacy-generator.js";

type Row<F extends keyof AuthoredFileSet["files"]> = NonNullable<AuthoredFileSet["files"][F]>["rows"][number];
type AcademicSessionRow = Row<"academicSessions.csv">;
type OrgRow = Row<"orgs.csv">;
type UserRow = Row<"users.csv">;
type RoleRow = Row<"roles.csv">;
type CourseRow = Row<"courses.csv">;
type ClassRow = Row<"classes.csv">;
type EnrollmentRow = Row<"enrollments.csv">;

/**
 * Configuration for generating a synthetic OneRoster rostering dataset.
 *
 * Named districts, named schools, and schoolDefaults are treated as minimums:
 * the generator always creates at least those entities, then fills additional
 * entities from counts when counts request more.
 */
export interface OneRosterGeneratorConfig {
  /** Export mode. Bulk emits blank status/dateLastModified; delta emits active timestamped rows. */
  mode?: Mode;
  /** Faker seed used to make generated data reproducible. Defaults to 42. */
  seed?: number;
  /** Data files to include. Omit to include every generated file. Empty files are always omitted. */
  files?: GeneratedDataFile[];
  /** Global generation counts used by every generated school unless overridden by schoolDefaults. */
  counts?: Partial<GeneratorCounts>;
  /** District defaults used before districtNames, including optional fixed sourcedIds. */
  districtDefaults?: DistrictGeneratorDefaults[];
  /** District names to use before falling back to faker-generated names. */
  districtNames?: string[];
  /** School names to use before falling back to faker-generated names. */
  schoolNames?: string[];
  /** Per-school generation overrides for named schools. */
  schoolDefaults?: SchoolGeneratorDefaults[];
  schoolYear?: {
    title?: string;
    year?: string;
    startDate?: string;
    endDate?: string;
    termTitle?: string;
    termStartDate?: string;
    termEndDate?: string;
  };
  idPrefixes?: Partial<IdPrefixes>;
  gradeBands?: string[];
  courseNames?: string[];
  systemName?: string;
  systemCode?: string;
}

type GeneratedKind = "academicSessions" | "orgs" | "users" | "roles" | "courses" | "classes" | "enrollments";

/** Supported generator file selectors, with or without the .csv extension. */
export type GeneratedDataFile = GeneratedKind | `${GeneratedKind}.csv`;

/** Global counts for generated districts, schools, users, courses, and classes. */
export interface GeneratorCounts {
  districts: number;
  schoolsPerDistrict: number;
  studentsPerSchool: number;
  teachersPerSchool: number;
  adminsPerSchool: number;
  parentsPerStudent: number;
  coursesPerSchool: number;
  classesPerSchool: number;
}

export type SchoolCounts = Omit<GeneratorCounts, "districts" | "schoolsPerDistrict">;

/** Per-district overrides applied to a specific generated district. */
export interface DistrictGeneratorDefaults {
  /** District name to write into orgs.csv. */
  name: string;
  /** Fixed district sourcedId to use instead of the generated district prefix and ordinal. */
  sourcedId?: string;
}

/** Per-school overrides applied to a specific generated school. */
export interface SchoolGeneratorDefaults {
  /** School name to write into orgs.csv. */
  name: string;
  /** Fixed school sourcedId to use instead of the generated school prefix and ordinal. */
  sourcedId?: string;
  /** District name for this school. Created automatically if not already listed in districtNames. */
  districtName?: string;
  /** Email domain for generated users at this school. */
  domain?: string;
  /** Count overrides for this school only. */
  counts?: Partial<SchoolCounts>;
  /** Grade bands for generated students, courses, and classes at this school. */
  gradeBands?: string[];
  /** Course names to cycle through for this school. */
  courseNames?: string[];
  /** Optional subject lists by course index. Missing entries use the course title. */
  subjectsPerCourse?: (string[] | undefined)[];
  /** Optional section counts by course index. Missing entries use the school class allocation. */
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

const defaultPrefixes: IdPrefixes = {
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
 * Generate a seeded OneRoster 1.2 Rostering file set for validation or writing.
 *
 * @param config District and school settings, seed, mode and file selection.
 * @returns Authored rows keyed by filename, with optional source metadata for the writer.
 * @throws Error for an unsupported file selector. Validate the returned records
 * with createOneRoster before relying on caller-provided IDs, dates and references.
 */
export function generateOneRosterFileSet(config: OneRosterGeneratorConfig = {}): AuthoredFileSet {
  const counts = { ...defaultCounts, ...config.counts };
  const prefixes = { ...defaultPrefixes, ...config.idPrefixes };
  const mode = config.mode ?? "bulk";
  const seed = config.seed ?? 42;
  const now = "2026-01-01T00:00:00.000Z";
  const status: RowStatus = mode === "bulk" ? undefined : "active";
  const dateLastModified = mode === "bulk" ? undefined : now;

  faker.seed(seed);

  const schoolYearTitle = config.schoolYear?.title ?? "2025-2026";
  const schoolYear = config.schoolYear?.year ?? "2026";
  const schoolYearId = `${prefixes.schoolYear}-${schoolYear}`;
  const termId = `${prefixes.term}-${schoolYear}-fall`;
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
    {
      sourcedId: termId,
      status,
      dateLastModified,
      title: config.schoolYear?.termTitle ?? "Fall Term",
      type: "term",
      startDate: config.schoolYear?.termStartDate ?? "2025-08-01",
      endDate: config.schoolYear?.termEndDate ?? "2025-12-20",
      parentSourcedId: schoolYearId,
      schoolYear
    }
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
    const districtId = districtPlan?.sourcedId ?? `${prefixes.district}-${districtOrdinal}`;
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
    const schoolId = schoolDefault?.sourcedId ?? `${prefixes.school}-${schoolOrdinal}`;
    const schoolName =
      schoolDefault?.name ?? config.schoolNames?.[schoolIndex] ?? `${faker.location.street()} School`;
    const districtId =
      (schoolDefault?.districtName ? districtIdByName.get(schoolDefault.districtName) : undefined) ??
      districtIds[schoolIndex % totalDistricts] ??
      `${prefixes.district}-${(schoolIndex % totalDistricts) + 1}`;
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

    for (let studentIndex = 0; studentIndex < school.counts.studentsPerSchool; studentIndex += 1) {
      studentOrdinal += 1;
      const studentId = `${prefixes.student}-${studentOrdinal}`;
      const parentIds: string[] = [];

      for (let parentIndex = 0; parentIndex < school.counts.parentsPerStudent; parentIndex += 1) {
        parentOrdinal += 1;
        const parentId = `${prefixes.parent}-${parentOrdinal}`;
        parentIds.push(parentId);
        const parent = createUser({
          id: parentId,
          orgId: school.sourcedId,
          domain: school.domain,
          status,
          dateLastModified,
          grade: "",
          agentSourcedIds: [studentId]
        });
        users.push(parent);
        roles.push(createRole(parentId, "parent", school.sourcedId, status, dateLastModified, prefixes));
      }

      const grade = school.gradeBands[studentIndex % school.gradeBands.length] ?? "09";
      const student = createUser({
        id: studentId,
        orgId: school.sourcedId,
        domain: school.domain,
        status,
        dateLastModified,
        grade,
        agentSourcedIds: parentIds
      });
      school.students.push(student);
      users.push(student);
      roles.push(createRole(studentId, "student", school.sourcedId, status, dateLastModified, prefixes));
    }

    for (let teacherIndex = 0; teacherIndex < school.counts.teachersPerSchool; teacherIndex += 1) {
      teacherOrdinal += 1;
      const teacherId = `${prefixes.teacher}-${teacherOrdinal}`;
      const teacher = createUser({
        id: teacherId,
        orgId: school.sourcedId,
        domain: school.domain,
        status,
        dateLastModified,
        grade: "",
        agentSourcedIds: []
      });
      school.teachers.push(teacher);
      users.push(teacher);
      roles.push(createRole(teacherId, "teacher", school.sourcedId, status, dateLastModified, prefixes));
    }

    for (let adminIndex = 0; adminIndex < school.counts.adminsPerSchool; adminIndex += 1) {
      adminOrdinal += 1;
      const adminId = `${prefixes.admin}-${adminOrdinal}`;
      const admin = createUser({
        id: adminId,
        orgId: school.sourcedId,
        domain: school.domain,
        status,
        dateLastModified,
        grade: "",
        agentSourcedIds: []
      });
      users.push(admin);
      roles.push(
        createRole(adminId, "siteAdministrator", school.sourcedId, status, dateLastModified, prefixes)
      );
    }

    for (let courseIndex = 0; courseIndex < school.counts.coursesPerSchool; courseIndex += 1) {
      courseOrdinal += 1;
      const title = school.courseNames[courseIndex % school.courseNames.length] ?? `Course ${courseOrdinal}`;
      const courseId = `${prefixes.course}-${schoolOrdinal}-${courseIndex + 1}`;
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
      school.courses.push(course);
      courses.push(course);
    }

    let classIndex = 0;
    for (const course of coursesForClasses(school)) {
      classOrdinal += 1;
      const classId = `${prefixes.class}-${schoolOrdinal}-${classIndex + 1}`;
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
        termSourcedIds: [termId],
        subjects: course.subjects,
        subjectCodes: course.subjectCodes,
        periods: [`${(classIndex % 8) + 1}`]
      };
      classes.push(classRow);

      const teacher = school.teachers[classIndex % Math.max(school.teachers.length, 1)];
      if (teacher) {
        enrollments.push(
          createEnrollment(
            `${prefixes.enrollment}-${classId}-${teacher.sourcedId}`,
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
            `${prefixes.enrollment}-${classId}-${student.sourcedId}`,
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

function createUser(input: {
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
  return {
    sourcedId: input.id,
    status: input.status,
    dateLastModified: input.dateLastModified,
    enabledUser: true,
    primaryOrgSourcedId: input.orgId,
    username: `${givenName}.${familyName}.${input.id}`.toLowerCase(),
    userIds: [],
    givenName,
    familyName,
    identifier: input.id,
    email: `${givenName}.${familyName}.${input.id}@${input.domain ?? "example.edu"}`.toLowerCase(),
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
  prefixes: IdPrefixes
): RoleRow {
  return {
    sourcedId: `${prefixes.role}-${userSourcedId}`,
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
