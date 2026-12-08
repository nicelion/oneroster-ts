import type { OneRosterDataset } from '@nicelion/oneroster-ts';
import { type DistrictDeparture } from '#lib/district-departure.js';
import { isStaffRole } from '#lib/staff-role.js';
import { classTermDates, isActiveOn, isEnrollmentActiveOn } from '#lib/assignment-dates.js';
import { RosterInputError } from './district-roster';

export function selectDistrictDepartures(
	dataset: OneRosterDataset,
	operation: DistrictDeparture,
	effectiveDate: string
) {
	if (!Number.isSafeInteger(operation.count) || operation.count < 1) {
		throw new RosterInputError('Enter a positive whole-person departure count.');
	}

	const students = operation.group === 'student';
	const orgId = students ? operation.schoolId : operation.orgId;
	const org = dataset.orgs.find(({ sourcedId }) => sourcedId === orgId);
	if (!org || (org.type !== 'school' && (students || org.type !== 'district'))) {
		throw new RosterInputError('Choose a school or district from this roster.');
	}
	if (students ? !operation.grade : !isStaffRole(operation.role)) {
		throw new RosterInputError(students ? 'Choose a grade.' : 'Choose a staff role.');
	}

	const scopedRole = students ? 'student' : operation.role;
	const scopedUserIds = new Set(
		dataset.roles
			.filter(
				(role) =>
					role.orgSourcedId === orgId && role.role === scopedRole && isActiveOn(role, effectiveDate)
			)
			.map(({ userSourcedId }) => userSourcedId)
	);
	const eligible = dataset.users
		.filter(
			(user) =>
				scopedUserIds.has(user.sourcedId) && (!students || user.grades.includes(operation.grade))
		)
		.map(({ sourcedId }) => sourcedId)
		.sort();
	if (eligible.length < operation.count) {
		const group = students ? 'students' : 'staff members';
		throw new RosterInputError(
			`Requested ${operation.count} departures. Eligible ${group} in the selected group: ${eligible.length}.`
		);
	}

	return eligible.slice(0, operation.count);
}

export function applyDistrictDeparture(
	dataset: OneRosterDataset,
	userIds: readonly string[],
	effectiveDate: string
) {
	const departing = new Set(userIds);
	const terms = classTermDates(dataset);
	for (const user of dataset.users) {
		if (departing.has(user.sourcedId)) user.enabledUser = 'false';
	}
	for (const role of dataset.roles) {
		if (departing.has(role.userSourcedId) && isActiveOn(role, effectiveDate)) {
			role.endDate = effectiveDate;
		}
	}
	for (const enrollment of dataset.enrollments) {
		if (
			departing.has(enrollment.userSourcedId) &&
			isEnrollmentActiveOn(enrollment, effectiveDate, terms)
		) {
			enrollment.endDate = effectiveDate;
		}
	}
}
