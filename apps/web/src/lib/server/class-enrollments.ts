import type { EnrollmentRole, OneRosterDataset, SourcedId } from '@nicelion/oneroster-ts';
import { classTermDates, classTermEndOn, isEnrollmentActiveOn } from '#lib/assignment-dates.js';
import { nextAssignmentId } from './assignment-ids';
import { RosterInputError } from './district-roster';

export function addClassEnrollment(
	dataset: OneRosterDataset,
	{
		userId,
		schoolId,
		classId,
		role
	}: {
		userId: SourcedId;
		schoolId: SourcedId;
		classId: string;
		role: EnrollmentRole;
	},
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
		if (row.userSourcedId !== userId || row.classSourcedId !== classId || row.role !== role) {
			return false;
		}
		const overlapStart = row.beginDate > date ? row.beginDate : date;
		return overlapStart < endDate && isEnrollmentActiveOn(row, overlapStart, termsByClass);
	});
	if (alreadyEnrolled) {
		throw new RosterInputError(
			`This person already has an overlapping enrollment in ${section.title} for this role.`
		);
	}
	dataset.enrollments.push({
		sourcedId: nextAssignmentId(dataset, 'enrollment'),
		status: '',
		dateLastModified: '',
		classSourcedId: section.sourcedId,
		schoolSourcedId: schoolId,
		userSourcedId: userId,
		role,
		primary: role === 'teacher' ? 'false' : '',
		beginDate: date,
		endDate
	});
}
