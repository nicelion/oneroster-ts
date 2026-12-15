import type { IdFormats } from '@nicelion/oneroster-generator';

export const rosterCounts = {
	studentsPerSchool: { label: 'Students', defaultValue: 100 },
	teachersPerSchool: { label: 'Teachers', defaultValue: 10 },
	adminsPerSchool: { label: 'Administrators', defaultValue: 2 },
	parentsPerStudent: { label: 'Parents per student', defaultValue: 2 },
	coursesPerSchool: { label: 'Courses', defaultValue: 6 },
	classesPerSchool: { label: 'Classes', defaultValue: 12 }
} as const;

export const sourcedIdPrefixes = {
	district: 'District',
	school: 'School',
	student: 'Student',
	teacher: 'Teacher',
	admin: 'Administrator',
	parent: 'Parent',
	course: 'Course',
	class: 'Class',
	enrollment: 'Enrollment',
	role: 'Role',
	schoolYear: 'School year',
	term: 'Term'
} as const;

export const emailRoles = {
	student: 'Student',
	teacher: 'Teacher',
	admin: 'Administrator',
	parent: 'Parent'
} as const;

export const calendarFields = {
	title: { label: 'School year name', type: 'text' },
	startDate: { label: 'School year start', type: 'date' },
	endDate: { label: 'School year end', type: 'date' },
	termTitle: { label: 'Term name', type: 'text' },
	termStartDate: { label: 'Term start', type: 'date' },
	termEndDate: { label: 'Term end', type: 'date' }
} as const;

export type AcademicCalendar = Record<keyof typeof calendarFields, string>;
export const calendarKeys = Object.keys(calendarFields) as (keyof AcademicCalendar)[];
export const defaultCalendar: AcademicCalendar = {
	title: '2026–2027',
	startDate: '2026-08-01',
	endDate: '2027-07-01',
	termTitle: 'Fall Term',
	termStartDate: '2026-08-01',
	termEndDate: '2026-12-21'
};

export type CountKey = keyof typeof rosterCounts;
export type PrefixKey = keyof typeof sourcedIdPrefixes;
export type EmailRole = keyof typeof emailRoles;

export const countKeys = Object.keys(rosterCounts) as CountKey[];
export const prefixKeys = Object.keys(sourcedIdPrefixes) as PrefixKey[];
export const emailRoleKeys = Object.keys(emailRoles) as EmailRole[];

export function isCoursePlanCount(key: CountKey) {
	return key === 'coursesPerSchool' || key === 'classesPerSchool';
}

export const schoolGradeLevels: readonly string[] = [
	'KG',
	'01',
	'02',
	'03',
	'04',
	'05',
	'06',
	'07',
	'08',
	'09',
	'10',
	'11',
	'12'
];
export const defaultSchoolGrades: readonly string[] = ['09', '10', '11', '12'];

export type CourseDetails = {
	title: string;
	subjects?: string[];
	sections?: number;
};

export function parseCourseSubjects(value: string): string[] {
	return value
		.split(',')
		.map((subject) => subject.trim())
		.filter(Boolean);
}

export type SchoolProfile<Value extends number | string = number> = {
	id?: string;
	name: string;
	abbreviation?: string;
	sourcedId: string;
	grades?: string[];
	counts: Record<CountKey, Value>;
	courseDetails?: CourseDetails[];
};

export type DistrictProfile<Value extends number | string = number> = {
	name: string;
	abbreviation?: string;
	seed: Value;
	sourcedId: string;
	schools: SchoolProfile<Value>[];
	calendar: AcademicCalendar;
	idFormats?: IdFormats;
	idPrefixes: Partial<Record<PrefixKey, string>>;
	emailTemplates: Partial<Record<EmailRole, string>>;
};

export function mapRosterCounts<Value>(
	getValue: (key: CountKey) => Value
): Record<CountKey, Value> {
	return Object.fromEntries(countKeys.map((key) => [key, getValue(key)])) as Record<
		CountKey,
		Value
	>;
}

export function defaultSectionCount(classCount: number, courseCount: number, index: number) {
	return Math.floor(classCount / courseCount) + Number(index < classCount % courseCount);
}

export function coursePlanClassCount({ counts, courseDetails }: SchoolProfile<string>) {
	const courseCount = Number(counts.coursesPerSchool);
	const classCount = Number(counts.classesPerSchool);
	if (courseCount === 0) return 0;

	// Replace the default allotment for each course with an explicit section count.
	return (courseDetails ?? []).slice(0, courseCount).reduce((total, { sections }, index) => {
		return sections === undefined
			? total
			: total - defaultSectionCount(classCount, courseCount, index) + sections;
	}, classCount);
}

export function blankSchool(): SchoolProfile<string> {
	return {
		name: '',
		sourcedId: '',
		grades: [...defaultSchoolGrades],
		counts: mapRosterCounts((key) => String(rosterCounts[key].defaultValue))
	};
}
