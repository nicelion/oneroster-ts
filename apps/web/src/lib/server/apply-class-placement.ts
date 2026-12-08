import type { OneRosterDataset } from '@nicelion/oneroster-ts';
import { classTermDates } from '#lib/assignment-dates.js';
import {
	activePlacementRoles,
	placementEnrollmentRole,
	type ClassPlacement
} from '#lib/class-placement.js';
import { addClassEnrollment } from './class-enrollments';
import { RosterInputError } from './district-roster';

export function applyClassPlacement(
	source: OneRosterDataset,
	dataset: OneRosterDataset,
	{ userId, schoolId, role, classIds }: ClassPlacement,
	date: string
) {
	const membership = activePlacementRoles(source, date).find(
		(row) => row.userSourcedId === userId && row.orgSourcedId === schoolId && row.role === role
	);
	const enrollmentRole = placementEnrollmentRole(role);
	if (!membership || !enrollmentRole) {
		throw new RosterInputError(
			'Choose an existing person with a matching active role at the selected school on the Effective date.'
		);
	}
	if (!classIds.length) throw new RosterInputError('Choose at least one destination class.');
	if (new Set(classIds).size !== classIds.length) {
		throw new RosterInputError('Choose each destination class only once.');
	}
	const termsByClass = classTermDates(dataset);
	for (const classId of classIds) {
		addClassEnrollment(
			dataset,
			{
				userId: membership.userSourcedId,
				schoolId: membership.orgSourcedId,
				classId,
				role: enrollmentRole
			},
			date,
			termsByClass
		);
	}
}
