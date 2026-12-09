import { faker } from "@faker-js/faker";
import { dataFileSpecByDatasetKey, dataFileSpecByName, dataFileSpecs } from "./files.js";
import type { DataFileName, DatasetKey } from "./files.js";
import { createManifest } from "./manifest.js";
import type {
  AcademicSessionRow,
  ClassRow,
  CourseRow,
  EnrollmentRow,
  OneRosterDataset,
  OrgRow,
  RoleRow,
  UserRow
} from "./schemas.js";
import type { OneRosterMode, SourcedId } from "./types.js";

/**
 * Configuration for generating a synthetic OneRoster rostering dataset.
 *
 * Named districts, named schools, and schoolDefaults are treated as minimums:
 * the generator always creates at least those entities, then fills additional
 * entities from counts when counts request more.
 */
export interface OneRosterGeneratorConfig {
  /** Export mode. Bulk emits blank status/dateLastModified; delta emits active timestamped rows. */
  mode?: OneRosterMode;
  /** Faker seed used to make generated data reproducible. Defaults to 42. */
  seed?: number;
  /** Data files to include. Omit to include every supported rostering file. */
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

/** Supported generator file selector values: dataset keys or their CSV file names. */
export type GeneratedDataFile = DataFileName | DatasetKey;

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

type RowStatus = "" | "active" | "tobedeleted";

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
  admins: UserRow[];
  parents: UserRow[];
  courses: CourseRow[];
  classes: ClassRow[];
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
 * Generate a synthetic OneRoster dataset in memory.
 *
 * The returned object is already shaped like the supported CSV files and can be
 * validated with validateOneRosterDataset or written with writeOneRosterZip.
 *
 * @param config Optional generator configuration.
 * @returns A complete or selected-file OneRoster dataset.
 */
export function generateOneRosterDataset(config: OneRosterGeneratorConfig = {}): OneRosterDataset {
  const counts = { ...defaultCounts, ...config.counts };
  const prefixes = { ...defaultPrefixes, ...config.idPrefixes };
  const mode = config.mode ?? "bulk";
  const seed = config.seed ?? 42;
  const now = "2026-01-01T00:00:00.000Z";
  const status: RowStatus = mode === "bulk" ? "" : "active";
  const dateLastModified = mode === "bulk" ? "" : now;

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
  const totalDistricts = Math.max(
    counts.districts,
    districtPlans.length,
    namedSchoolCount > 0 ? 1 : 0
  );
  const totalSchools = Math.max(
    totalDistricts * counts.schoolsPerDistrict,
    namedSchoolCount
  );

  const academicSessions: AcademicSessionRow[] = [
    {
      sourcedId: asSourcedId(schoolYearId),
      status,
      dateLastModified,
      title: schoolYearTitle,
      type: "schoolYear",
      startDate: config.schoolYear?.startDate ?? "2025-08-01",
      endDate: config.schoolYear?.endDate ?? "2026-06-30",
      parentSourcedId: "",
      schoolYear
    },
    {
      sourcedId: asSourcedId(termId),
      status,
      dateLastModified,
      title: config.schoolYear?.termTitle ?? "Fall Term",
      type: "term",
      startDate: config.schoolYear?.termStartDate ?? "2025-08-01",
      endDate: config.schoolYear?.termEndDate ?? "2025-12-20",
      parentSourcedId: asSourcedId(schoolYearId),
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
    const districtName =
      districtPlan?.name ?? `${faker.location.city()} Unified District`;
    districtIdByName.set(districtName, districtId);
    districtIds.push(districtId);
    orgs.push({
      sourcedId: asSourcedId(districtId),
      status,
      dateLastModified,
      name: districtName,
      type: "district",
      identifier: `D-${districtOrdinal.toString().padStart(3, "0")}`,
      parentSourcedId: ""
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
      sourcedId: asSourcedId(schoolId),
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
      admins: [],
      parents: [],
      courses: [],
      classes: []
    };
    schools.push(school);
    orgs.push({
      sourcedId: asSourcedId(schoolId),
      status,
      dateLastModified,
      name: schoolName,
      type: "school",
      identifier: `S-${schoolOrdinal.toString().padStart(3, "0")}`,
      parentSourcedId: asSourcedId(districtId)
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
          role: "parent",
          orgId: school.sourcedId,
          domain: school.domain,
          status,
          dateLastModified,
          grade: "",
          agentSourcedIds: [studentId]
        });
        school.parents.push(parent);
        users.push(parent);
        roles.push(createRole(parentId, parentId, "parent", school.sourcedId, status, dateLastModified, prefixes));
      }

      const grade = school.gradeBands[studentIndex % school.gradeBands.length] ?? "09";
      const student = createUser({
        id: studentId,
        role: "student",
        orgId: school.sourcedId,
        domain: school.domain,
        status,
        dateLastModified,
        grade,
        agentSourcedIds: parentIds
      });
      school.students.push(student);
      users.push(student);
      roles.push(createRole(studentId, studentId, "student", school.sourcedId, status, dateLastModified, prefixes));
    }

    for (let teacherIndex = 0; teacherIndex < school.counts.teachersPerSchool; teacherIndex += 1) {
      teacherOrdinal += 1;
      const teacherId = `${prefixes.teacher}-${teacherOrdinal}`;
      const teacher = createUser({
        id: teacherId,
        role: "teacher",
        orgId: school.sourcedId,
        domain: school.domain,
        status,
        dateLastModified,
        grade: "",
        agentSourcedIds: []
      });
      school.teachers.push(teacher);
      users.push(teacher);
      roles.push(createRole(teacherId, teacherId, "teacher", school.sourcedId, status, dateLastModified, prefixes));
    }

    for (let adminIndex = 0; adminIndex < school.counts.adminsPerSchool; adminIndex += 1) {
      adminOrdinal += 1;
      const adminId = `${prefixes.admin}-${adminOrdinal}`;
      const admin = createUser({
        id: adminId,
        role: "administrator",
        orgId: school.sourcedId,
        domain: school.domain,
        status,
        dateLastModified,
        grade: "",
        agentSourcedIds: []
      });
      school.admins.push(admin);
      users.push(admin);
      roles.push(
        createRole(adminId, adminId, "siteAdministrator", school.sourcedId, status, dateLastModified, prefixes)
      );
    }

    for (let courseIndex = 0; courseIndex < school.counts.coursesPerSchool; courseIndex += 1) {
      courseOrdinal += 1;
      const title = school.courseNames[courseIndex % school.courseNames.length] ?? `Course ${courseOrdinal}`;
      const courseId = `${prefixes.course}-${schoolOrdinal}-${courseIndex + 1}`;
      const subjects = school.subjectsPerCourse?.[courseIndex];
      const course: CourseRow = {
        sourcedId: asSourcedId(courseId),
        status,
        dateLastModified,
        schoolYearSourcedId: asSourcedId(schoolYearId),
        title,
        courseCode: `C-${courseOrdinal.toString().padStart(3, "0")}`,
        grades: school.gradeBands,
        orgSourcedId: asSourcedId(school.sourcedId),
        subjects: subjects ? [...subjects] : [title],
        subjectCodes: []
      };
      school.courses.push(course);
      courses.push(course);
    }

    let classIndex = 0;
    for (const course of coursesForClasses(school)) {
      classOrdinal += 1;
      const classId = `${prefixes.class}-${schoolOrdinal}-${classIndex + 1}`;
      const classRow: ClassRow = {
        sourcedId: asSourcedId(classId),
        status,
        dateLastModified,
        title: `${course.title} ${classIndex + 1}`,
        grades: course.grades,
        courseSourcedId: asSourcedId(course.sourcedId),
        classCode: `CLS-${classOrdinal.toString().padStart(4, "0")}`,
        classType: "scheduled",
        location: `Room ${100 + classIndex}`,
        schoolSourcedId: asSourcedId(school.sourcedId),
        termSourcedIds: asSourcedIds([termId]),
        subjects: course.subjects,
        subjectCodes: course.subjectCodes,
        periods: [`${(classIndex % 8) + 1}`]
      };
      school.classes.push(classRow);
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
            "true",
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
            "",
            status,
            dateLastModified
          )
        );
      }
      classIndex += 1;
    }
  }

  const datasetWithoutManifest = {
    academicSessions,
    orgs,
    courses,
    classes,
    users,
    roles,
    enrollments
  };

  return applyFileSelection(
    datasetWithoutManifest,
    config.files,
    mode,
    {
      systemName: config.systemName,
      systemCode: config.systemCode
    }
  );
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
  role: UserRow["role"];
  orgId: string;
  domain?: string;
  status: RowStatus;
  dateLastModified: string;
  grade: string;
  agentSourcedIds: string[];
}): UserRow {
  const givenName = faker.person.firstName();
  const familyName = faker.person.lastName();
  return {
    sourcedId: asSourcedId(input.id),
    status: input.status,
    dateLastModified: input.dateLastModified,
    enabledUser: "true",
    orgSourcedIds: asSourcedIds([input.orgId]),
    role: input.role,
    username: `${givenName}.${familyName}.${input.id}`.toLowerCase(),
    userIds: [],
    givenName,
    familyName,
    middleName: "",
    identifier: input.id,
    email: `${givenName}.${familyName}.${input.id}@${input.domain ?? "example.edu"}`.toLowerCase(),
    sms: "",
    phone: "",
    agentSourcedIds: asSourcedIds(input.agentSourcedIds),
    grades: input.grade ? [input.grade] : [],
    password: ""
  };
}

function createRole(
  id: string,
  userSourcedId: string,
  role: RoleRow["role"],
  orgSourcedId: string,
  status: RowStatus,
  dateLastModified: string,
  prefixes: IdPrefixes
): RoleRow {
  return {
    sourcedId: asSourcedId(`${prefixes.role}-${id}`),
    status,
    dateLastModified,
    userSourcedId: asSourcedId(userSourcedId),
    roleType: "primary",
    role,
    beginDate: "",
    endDate: "",
    orgSourcedId: asSourcedId(orgSourcedId),
    userProfile: ""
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
  dateLastModified: string
): EnrollmentRow {
  return {
    sourcedId: asSourcedId(sourcedId),
    status,
    dateLastModified,
    classSourcedId: asSourcedId(classSourcedId),
    schoolSourcedId: asSourcedId(schoolSourcedId),
    userSourcedId: asSourcedId(userSourcedId),
    role,
    primary,
    beginDate: "",
    endDate: ""
  };
}

function asSourcedId(value: string): SourcedId {
  return value as SourcedId;
}

function asSourcedIds(values: string[]): SourcedId[] {
  return values as SourcedId[];
}

/**
 * Keep only selected data files while preserving a correct manifest.
 *
 * Partial delta exports commonly include rows that reference records already in
 * the receiving system, so the generator first builds a coherent graph and then
 * trims the file set requested by config.files.
 */
function applyFileSelection(
  dataset: Omit<OneRosterDataset, "manifest">,
  files: GeneratedDataFile[] | undefined,
  mode: OneRosterMode,
  manifestOptions: { systemName?: string; systemCode?: string }
): OneRosterDataset {
  const selectedKeys = new Set<DatasetKey>(
    files ? files.map(resolveGeneratedFile) : dataFileSpecs.map((spec) => spec.datasetKey)
  );
  const filteredDataset = { ...dataset };

  for (const spec of dataFileSpecs) {
    if (!selectedKeys.has(spec.datasetKey)) {
      filteredDataset[spec.datasetKey] = [] as never;
    }
  }

  return {
    manifest: createManifest(filteredDataset, manifestOptions).map((row) =>
      row.propertyName.startsWith("file.")
        ? {
            ...row,
            value: row.value === "bulk" ? mode : row.value
          }
        : row
    ),
    ...filteredDataset
  };
}

function resolveGeneratedFile(file: GeneratedDataFile): DatasetKey {
  const datasetKey =
    dataFileSpecByName.get(file as DataFileName)?.datasetKey ??
    dataFileSpecByDatasetKey.get(file as DatasetKey)?.datasetKey;
  if (!datasetKey) {
    throw new Error(`Unsupported OneRoster generated file: ${file}`);
  }
  return datasetKey;
}

function resolveSchoolCounts(
  counts: GeneratorCounts,
  overrides: Partial<SchoolCounts> = {}
): SchoolCounts {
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
