import type { OneRosterDataset } from '@nicelion/oneroster-ts';
import { classTermDates, isActiveOn, isEnrollmentActiveOn } from '#lib/assignment-dates.js';
import type { ClassEnrollmentChange, SchoolTransfer } from '#lib/roster-scenario.js';
import { nextAssignmentId } from './assignment-ids';
import { addClassEnrollment } from './class-enrollments';
import { RosterInputError } from './district-roster';
import { endAssignmentOn } from './end-assignment';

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
	addClassEnrollment(
		dataset,
		{
			userId: source.userSourcedId,
			schoolId: source.schoolSourcedId,
			classId: operation.destinationClassId,
			role: 'student'
		},
		date,
		termsByClass
	);
	endAssignmentOn(source, date);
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
			endAssignmentOn(enrollment, date);
		}
	}
	for (const classId of destinationClassIds) {
		addClassEnrollment(
			dataset,
			{ userId: user.sourcedId, schoolId: destination.sourcedId, classId, role: 'student' },
			date,
			termsByClass
		);
	}
	for (const role of sourceRoles) endAssignmentOn(role, date);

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
