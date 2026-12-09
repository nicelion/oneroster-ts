import type { OneRosterDataset } from '@nicelion/oneroster-ts';
import { placementEnrollmentRole } from '#lib/class-placement.js';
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
	const teachingChoices = new Map<string, { action: 'end' | 'continue'; operationIndex: number }>();

	for (const [operationIndex, operation] of operations.entries()) {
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
					if (
						previous &&
						previous.operationIndex !== operationIndex &&
						(previous.action !== action || action === 'end')
					)
						conflict(operation.userId, 'Choose one outcome for each active teaching assignment.');
					teachingChoices.set(enrollmentId, { action, operationIndex });
				}
				break;
		}
	}

	const sourceEnrollments = new Map(
		source.enrollments.map((row) => [row.sourcedId as string, row])
	);
	const changedRoles = new Set(
		operations.flatMap((operation) =>
			operation.kind === 'staff-role-change' ? [operation.sourceRoleId] : []
		)
	);
	const classWrites = new Map<string, number>();
	function registerClasses(
		operationIndex: number,
		userId: string,
		classIds: readonly string[],
		role: string
	) {
		for (const classId of classIds) {
			const key = JSON.stringify([userId, classId, role]);
			const previous = classWrites.get(key);
			if (previous !== undefined && previous !== operationIndex) {
				conflict(
					userId,
					'Choose only one operation assigning this person to the same class and role.'
				);
			}
			classWrites.set(key, operationIndex);
		}
	}

	for (const [operationIndex, operation] of operations.entries()) {
		if (operation.kind === 'school-transfer') {
			registerClasses(operationIndex, operation.userId, operation.destinationClassIds, 'student');
		}
		if (operation.kind === 'class-placement') {
			const { userId, schoolId, role, classIds } = operation;
			if (transfers.get(userId) === schoolId) {
				conflict(userId, 'Cannot place a person in classes at the school they transfer from.');
			}
			if (
				source.roles.some(
					(row) =>
						row.userSourcedId === userId &&
						row.orgSourcedId === schoolId &&
						row.role === role &&
						changedRoles.has(row.sourcedId)
				)
			) {
				conflict(userId, 'Class placement cannot use the Staff role chosen to end.');
			}
			const enrollmentRole = placementEnrollmentRole(role);
			if (enrollmentRole) registerClasses(operationIndex, userId, classIds, enrollmentRole);
		}
		if (operation.kind !== 'class-enrollment-change') continue;
		const enrollment = sourceEnrollments.get(operation.sourceEnrollmentId);
		if (enrollment?.userSourcedId !== operation.userId) continue;
		if (transfers.get(operation.userId) === enrollment.schoolSourcedId) {
			conflict(
				operation.userId,
				'Choose either Class enrollment change or School transfer from that school.'
			);
		}
		registerClasses(operationIndex, operation.userId, [operation.destinationClassId], 'student');
	}
}

function requireUnclaimed(claims: Set<string>, key: string, userId: string, label: string) {
	if (claims.has(key)) conflict(userId, `Choose only one ${label}`);
	claims.add(key);
}

function conflict(userId: string, message: string): never {
	throw new RosterInputError(`Conflicting operations for ${userId}. ${message}`);
}
