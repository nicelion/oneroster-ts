import type { OneRosterDataset } from '@nicelion/oneroster-ts';
import type { RosterOperation } from '#lib/roster-scenario.js';
import { RosterInputError } from './district-roster';

export function validateRosterOperationConflicts(
	source: OneRosterDataset,
	operations: readonly RosterOperation[]
) {
	const accessUsers = new Set<string>();
	const transfers = new Map<string, string>();
	const enrollments = new Set<string>();
	const staffRoles = new Set<string>();
	const teachingChoices = new Map<string, 'end' | 'continue'>();

	for (const operation of operations) {
		switch (operation.kind) {
			case 'access':
				requireUnclaimed(
					accessUsers,
					operation.userId,
					operation.userId,
					'Access-only change per person.'
				);
				break;
			case 'school-transfer':
				if (transfers.has(operation.userId))
					conflict(operation.userId, 'Choose only one School transfer per student.');
				transfers.set(operation.userId, operation.sourceSchoolId);
				break;
			case 'class-enrollment-change':
				requireUnclaimed(
					enrollments,
					operation.sourceEnrollmentId,
					operation.userId,
					'Class enrollment change per source enrollment.'
				);
				break;
			case 'staff-role-change':
				requireUnclaimed(
					staffRoles,
					operation.sourceRoleId,
					operation.userId,
					'Staff role change per source role.'
				);
				for (const { enrollmentId, action } of operation.teachingAssignments) {
					const previous = teachingChoices.get(enrollmentId);
					if (previous && (previous !== action || action === 'end'))
						conflict(operation.userId, 'Choose one outcome for each active teaching assignment.');
					teachingChoices.set(enrollmentId, action);
				}
				break;
		}
	}

	for (const operation of operations) {
		if (operation.kind !== 'class-enrollment-change') continue;
		const sourceSchoolId = transfers.get(operation.userId);
		if (!sourceSchoolId) continue;
		if (
			source.enrollments.some(
				(row) =>
					row.sourcedId === operation.sourceEnrollmentId &&
					row.userSourcedId === operation.userId &&
					row.schoolSourcedId === sourceSchoolId
			)
		) {
			conflict(
				operation.userId,
				'Choose either Class enrollment change or School transfer from that school.'
			);
		}
	}
}

function requireUnclaimed(claims: Set<string>, key: string, userId: string, label: string) {
	if (claims.has(key)) conflict(userId, `Choose only one ${label}`);
	claims.add(key);
}

function conflict(userId: string, message: string): never {
	throw new RosterInputError(`Conflicting operations for ${userId}. ${message}`);
}
