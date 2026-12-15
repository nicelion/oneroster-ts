import type { Roster } from '#lib/roster.js';
import type { RosterScenarioInput } from '#lib/roster-scenario.js';
import { selectDistrictDepartures } from './apply-district-departure';
import { checkAdvancement, selectGraduates } from './apply-grade-progression';
import { RosterInputError } from './district-roster';

export function planRosterDepartures(
	source: Roster,
	{ effectiveDate, operations: requested }: RosterScenarioInput
) {
	const departing = new Map<string, string>();
	function register(userIds: readonly string[], label: string) {
		for (const userId of userIds) {
			if (departing.has(userId)) {
				throw new RosterInputError(
					`${userId} is selected by more than one District departure or Graduation operation.`
				);
			}
			departing.set(userId, label);
		}
	}
	const operations = requested.map((operation) => {
		if (operation.kind === 'departure') {
			const selectedUserIds = selectDistrictDepartures(source, operation, effectiveDate);
			register(selectedUserIds, 'District departure');
			return { ...operation, selectedUserIds };
		}
		if (operation.kind === 'advance-grade') checkAdvancement(source, operation, effectiveDate);
		if (operation.kind === 'graduation') {
			register(selectGraduates(source, operation, effectiveDate), 'Graduation');
		}
		return operation;
	});

	for (const operation of operations) {
		if (!('userId' in operation)) continue;
		const departure = departing.get(operation.userId);
		if (!departure) continue;
		const conflict = conflictingWithDeparture(operation);
		if (conflict) {
			throw new RosterInputError(
				`Conflicting operations for ${operation.userId}. Choose either ${departure} or ${conflict}.`
			);
		}
	}
	return operations;
}

function conflictingWithDeparture(operation: RosterScenarioInput['operations'][number]) {
	switch (operation.kind) {
		case 'class-placement':
			return 'Class placement';
		case 'class-enrollment-change':
			return 'Class enrollment change';
		case 'school-transfer':
			return 'School transfer';
		case 'staff-role-change':
			return 'Staff role change';
		case 'access':
			return operation.enabledUser === 'true' ? 'Enable access' : undefined;
	}
}
