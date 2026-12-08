import { type EnrollmentRow, type OneRosterDataset, type SourcedId } from '@nicelion/oneroster-ts';
import {
	classTermDates,
	classTermEndOn,
	isActiveOn,
	isEnrollmentActiveOn
} from '#lib/assignment-dates.js';
import type {
	ClassEnrollmentChange,
	RosterOperation,
	SchoolTransfer
} from '#lib/roster-scenario.js';
import { nextAssignmentId } from './assignment-ids';
import { RosterInputError } from './district-roster';

export function validateStudentMovementConflicts(
	source: OneRosterDataset,
	operations: readonly RosterOperation[]
) {
	const transfers = operations.filter((operation) => operation.kind === 'school-transfer');
	for (const operation of operations) {
		if (operation.kind !== 'class-enrollment-change') continue;
		const enrollment = source.enrollments.find(
			(row) =>
				row.sourcedId === operation.sourceEnrollmentId && row.userSourcedId === operation.userId
		);
		if (
			transfers.some(
				(transfer) =>
					transfer.userId === operation.userId &&
					transfer.sourceSchoolId === enrollment?.schoolSourcedId
			)
		) {
			throw new RosterInputError(
				`Conflicting operations for ${operation.userId}. Choose either Class enrollment change or School transfer from that school.`
			);
		}
	}
}

function studentAtSchool(
	dataset: OneRosterDataset,
	userId: string,
	schoolId: string,
	date: string
) {
	return dataset.roles.filter(
		(role) =>
			role.userSourcedId === userId &&
			role.orgSourcedId === schoolId &&
			role.role === 'student' &&
			isActiveOn(role, date)
	);
}

function addStudentEnrollment(
	dataset: OneRosterDataset,
	userId: SourcedId,
	schoolId: SourcedId,
	classId: string,
	date: string,
	termsByClass: ReturnType<typeof classTermDates>
) {
	const section = dataset.classes.find(
		(row) => row.schoolSourcedId === schoolId && row.sourcedId === classId
	);
	if (!section) throw new RosterInputError('Choose a destination class at the selected school.');
	const endDate = classTermEndOn(section.sourcedId, date, termsByClass);
	if (!endDate) {
		throw new RosterInputError(
			`The destination class ${section.title} has no term on the Effective date.`
		);
	}
	const alreadyEnrolled = dataset.enrollments.some((row) => {
		if (row.userSourcedId !== userId || row.classSourcedId !== classId || row.role !== 'student') {
			return false;
		}
		const overlapStart = row.beginDate > date ? row.beginDate : date;
		return overlapStart < endDate && isEnrollmentActiveOn(row, overlapStart, termsByClass);
	});
	if (alreadyEnrolled) {
		throw new RosterInputError(
			`This student already has an overlapping enrollment in ${section.title}.`
		);
	}
	const enrollment: EnrollmentRow = {
		sourcedId: nextAssignmentId(dataset, 'enrollment'),
		status: '',
		dateLastModified: '',
		classSourcedId: section.sourcedId,
		schoolSourcedId: schoolId,
		userSourcedId: userId,
		role: 'student',
		primary: '',
		beginDate: date,
		endDate
	};
	dataset.enrollments.push(enrollment);
}

export function applyClassEnrollmentChange(
	dataset: OneRosterDataset,
	operation: ClassEnrollmentChange,
	date: string
) {
	const termsByClass = classTermDates(dataset);
	const source = dataset.enrollments.find(
		(row) =>
			row.sourcedId === operation.sourceEnrollmentId &&
			row.userSourcedId === operation.userId &&
			row.role === 'student'
	);
	if (!source || !isEnrollmentActiveOn(source, date, termsByClass)) {
		throw new RosterInputError(
			'Choose an active Class enrollment for this student on the Effective date.'
		);
	}
	if (!studentAtSchool(dataset, source.userSourcedId, source.schoolSourcedId, date).length) {
		throw new RosterInputError(
			'This student has no active membership at the school on the Effective date.'
		);
	}
	if (source.classSourcedId === operation.destinationClassId) {
		throw new RosterInputError('Choose a different class for the section change.');
	}
	addStudentEnrollment(
		dataset,
		source.userSourcedId,
		source.schoolSourcedId,
		operation.destinationClassId,
		date,
		termsByClass
	);
	source.endDate = date;
}

export function applySchoolTransfer(
	dataset: OneRosterDataset,
	operation: SchoolTransfer,
	date: string
) {
	const { userId, sourceSchoolId, destinationSchoolId, destinationClassIds } = operation;
	const user = dataset.users.find(({ sourcedId }) => sourcedId === userId);
	const sourceSchool = dataset.orgs.find(
		({ sourcedId, type }) => sourcedId === sourceSchoolId && type === 'school'
	);
	const destination = dataset.orgs.find(
		({ sourcedId, type }) => sourcedId === destinationSchoolId && type === 'school'
	);
	if (!user) throw new RosterInputError('Choose a student from this roster.');
	if (!sourceSchool || !destination || sourceSchool === destination) {
		throw new RosterInputError('Choose two different schools for the transfer.');
	}
	const sourceRoles = studentAtSchool(dataset, userId, sourceSchoolId, date);
	if (!sourceRoles.length) {
		throw new RosterInputError(
			'This student has no active membership at the source school on the Effective date.'
		);
	}
	const conflictingRole = dataset.roles.some(
		(role) =>
			role.userSourcedId === userId &&
			role.orgSourcedId === destinationSchoolId &&
			role.role === 'student' &&
			(!role.endDate || date < role.endDate)
	);
	if (conflictingRole) {
		throw new RosterInputError(
			'This student already has an active or scheduled membership at the destination school.'
		);
	}
	if (new Set(destinationClassIds).size !== destinationClassIds.length) {
		throw new RosterInputError('Choose each destination class only once.');
	}

	const termsByClass = classTermDates(dataset);
	for (const enrollment of dataset.enrollments) {
		if (
			enrollment.userSourcedId === userId &&
			enrollment.schoolSourcedId === sourceSchoolId &&
			isEnrollmentActiveOn(enrollment, date, termsByClass)
		) {
			enrollment.endDate = date;
		}
	}
	for (const classId of destinationClassIds) {
		addStudentEnrollment(
			dataset,
			user.sourcedId,
			destination.sourcedId,
			classId,
			date,
			termsByClass
		);
	}
	for (const role of sourceRoles) role.endDate = date;

	const previous = sourceRoles.find(({ roleType }) => roleType === 'primary') ?? sourceRoles[0];
	dataset.roles.push({
		...previous,
		sourcedId: nextAssignmentId(dataset, 'role'),
		orgSourcedId: destination.sourcedId,
		status: '',
		dateLastModified: '',
		beginDate: date,
		endDate: ''
	});
	const membershipOrder = user.orgSourcedIds.includes(sourceSchool.sourcedId)
		? user.orgSourcedIds.map((id) => (id === sourceSchool.sourcedId ? destination.sourcedId : id))
		: [...user.orgSourcedIds, destination.sourcedId];
	user.orgSourcedIds = [...new Set(membershipOrder)];
}
