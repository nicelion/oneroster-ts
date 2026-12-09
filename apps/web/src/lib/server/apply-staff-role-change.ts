import type { OneRosterDataset } from '@nicelion/oneroster-ts';
import { isStaffRole } from '#lib/staff-role.js';
import {
	activeStaffRoles,
	activeTeachingAssignments,
	type StaffRoleChange
} from '#lib/staff-role-change.js';
import { nextAssignmentId } from './assignment-ids';
import { RosterInputError } from './district-roster';
import { endAssignmentOn } from './end-assignment';

export function applyStaffRoleChange(
	baseline: OneRosterDataset,
	dataset: OneRosterDataset,
	operation: StaffRoleChange,
	date: string
) {
	const { userId, sourceRoleId, replacementRole, teachingAssignments } = operation;
	const source = activeStaffRoles(baseline, date).find(
		(row) => row.sourcedId === sourceRoleId && row.userSourcedId === userId
	);
	if (!source) {
		throw new RosterInputError('Choose an active Staff role for this user on the Effective date.');
	}
	if (!isStaffRole(replacementRole) || source.role === replacementRole) {
		throw new RosterInputError('Choose a different Staff role as the replacement.');
	}
	const overlappingRole = [...baseline.roles, ...dataset.roles].some(
		(row) =>
			row.userSourcedId === userId &&
			row.orgSourcedId === source.orgSourcedId &&
			row.role === replacementRole &&
			(!row.endDate || date < row.endDate) &&
			(!source.endDate || !row.beginDate || row.beginDate < source.endDate)
	);
	if (overlappingRole) {
		throw new RosterInputError(
			'This staff member already has the replacement role during that period.'
		);
	}

	const active = activeTeachingAssignments(baseline, userId, date);
	const choices = new Map(
		teachingAssignments.map(({ enrollmentId, action }) => [enrollmentId, action])
	);
	if (
		choices.size !== teachingAssignments.length ||
		choices.size !== active.length ||
		active.some(
			({ sourcedId }) => choices.get(sourcedId) !== 'end' && choices.get(sourcedId) !== 'continue'
		)
	) {
		throw new RosterInputError('Choose End or Continue once for each active teaching assignment.');
	}

	dataset.roles.push({
		...source,
		sourcedId: nextAssignmentId(dataset, 'role'),
		role: replacementRole,
		status: '',
		dateLastModified: '',
		beginDate: date
	});
	endAssignmentOn(
		dataset.roles.find(({ sourcedId }) => sourcedId === sourceRoleId)!,
		date
	);
	for (const enrollment of dataset.enrollments) {
		if (choices.get(enrollment.sourcedId) === 'end') endAssignmentOn(enrollment, date);
	}
}
