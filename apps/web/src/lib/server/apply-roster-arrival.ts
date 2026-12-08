import { createHash } from 'node:crypto';
import {
	generateOneRosterDataset,
	userRoleSchema,
	type OneRosterDataset,
	type SourcedId
} from '@nicelion/oneroster-ts';
import { classTermDates, classTermEndOn } from '#lib/assignment-dates.js';
import { isStaffDepartureRole } from '#lib/district-departure.js';
import { exportFiles } from '#lib/export-selection.js';
import { districtGradeSequence } from '#lib/grade-progression.js';
import { staffEnrollmentRoles, type RosterArrival } from '#lib/roster-arrival.js';
import { RosterInputError } from './district-roster';

export function applyRosterArrival(
	dataset: OneRosterDataset,
	operation: RosterArrival,
	date: string
) {
	const { count, schoolId, classIds, group } = operation;
	if (!Number.isSafeInteger(count) || count < 1) {
		throw new RosterInputError('Enter a positive whole-person arrival count.');
	}
	const school = dataset.orgs.find(
		({ sourcedId, type }) => sourcedId === schoolId && type === 'school'
	);
	if (!school) throw new RosterInputError('Choose a school for these arrivals.');
	if (group === 'student' && !districtGradeSequence.includes(operation.grade)) {
		throw new RosterInputError('Choose a supported grade for the new students.');
	}
	if (group === 'staff' && !isStaffDepartureRole(operation.role)) {
		throw new RosterInputError('Choose a staff role for the new staff.');
	}
	const role = group === 'student' ? 'student' : operation.role;
	const enrollmentRole = group === 'student' ? 'student' : staffEnrollmentRoles[operation.role];
	if (classIds.length && !enrollmentRole) {
		throw new RosterInputError('This staff role has no corresponding Class enrollment role.');
	}
	if (new Set(classIds).size !== classIds.length) {
		throw new RosterInputError('Choose each initial class only once.');
	}
	const termsByClass = classTermDates(dataset);
	const sections = classIds.map((id) => {
		const section = dataset.classes.find(
			({ sourcedId, schoolSourcedId }) => sourcedId === id && schoolSourcedId === school.sourcedId
		);
		if (!section) throw new RosterInputError('Choose initial classes at the selected school.');
		const endDate = classTermEndOn(section.sourcedId, date, termsByClass);
		if (!endDate) {
			throw new RosterInputError(
				`The initial class ${section.title} has no term on the Effective date.`
			);
		}
		return { classSourcedId: section.sourcedId, endDate };
	});

	// Scenarios retain existing rows, so the working snapshot includes every identity used so far.
	const used = new Set(
		exportFiles.flatMap((file) => dataset[file].map(({ sourcedId }) => sourcedId))
	);
	const nextOrdinal = { student: 1, staff: 1, role: 1, enrollment: 1 };
	function nextId(kind: keyof typeof nextOrdinal) {
		for (;;) {
			const id = `scenario-arrival-${kind}-${nextOrdinal[kind]++}` as SourcedId;
			if (used.has(id)) continue;
			used.add(id);
			return id;
		}
	}

	const firstUserId = nextId(group);
	const seed = createHash('sha256')
		.update(JSON.stringify([school.sourcedId, date, firstUserId]))
		.digest()
		.readUInt32BE();
	const generated = generateOneRosterDataset({
		mode: 'bulk',
		seed,
		counts: {
			districts: 1,
			schoolsPerDistrict: 1,
			studentsPerSchool: group === 'student' ? count : 0,
			teachersPerSchool: group === 'staff' ? count : 0,
			adminsPerSchool: 0,
			parentsPerStudent: 0,
			coursesPerSchool: 0,
			classesPerSchool: 0
		},
		gradeBands: group === 'student' ? [operation.grade] : undefined
	});

	const legacyRole = userRoleSchema.safeParse(role);
	for (const [index, user] of generated.users.entries()) {
		const sourcedId = index === 0 ? firstUserId : nextId(group);
		dataset.users.push({
			...user,
			sourcedId,
			identifier: sourcedId,
			username: sourcedId,
			email: `${sourcedId}@example.edu`,
			orgSourcedIds: [school.sourcedId],
			role: legacyRole.success ? legacyRole.data : 'administrator'
		});
		dataset.roles.push({
			sourcedId: nextId('role'),
			status: '',
			dateLastModified: '',
			userSourcedId: sourcedId,
			roleType: 'primary',
			role,
			beginDate: date,
			endDate: '',
			orgSourcedId: school.sourcedId,
			userProfile: ''
		});
		if (!enrollmentRole) continue;
		for (const { classSourcedId, endDate } of sections) {
			dataset.enrollments.push({
				sourcedId: nextId('enrollment'),
				status: '',
				dateLastModified: '',
				classSourcedId,
				schoolSourcedId: school.sourcedId,
				userSourcedId: sourcedId,
				role: enrollmentRole,
				primary: enrollmentRole === 'teacher' ? 'false' : '',
				beginDate: date,
				endDate
			});
		}
	}
}
