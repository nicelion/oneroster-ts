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

export type CountKey = keyof typeof rosterCounts;
export type PrefixKey = keyof typeof sourcedIdPrefixes;
export type EmailRole = keyof typeof emailRoles;

export const countKeys = Object.keys(rosterCounts) as CountKey[];
export const prefixKeys = Object.keys(sourcedIdPrefixes) as PrefixKey[];
export const emailRoleKeys = Object.keys(emailRoles) as EmailRole[];

export type SchoolProfile<Value extends number | string = number> = {
	name: string;
	abbreviation?: string;
	sourcedId: string;
	counts: Record<CountKey, Value>;
};

export type DistrictProfile<Value extends number | string = number> = {
	name: string;
	abbreviation?: string;
	seed: Value;
	sourcedId: string;
	schools: SchoolProfile<Value>[];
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

export function blankSchool(): SchoolProfile<string> {
	return {
		name: '',
		sourcedId: '',
		counts: mapRosterCounts((key) => String(rosterCounts[key].defaultValue))
	};
}
