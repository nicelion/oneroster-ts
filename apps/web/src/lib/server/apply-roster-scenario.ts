import {
	applyScenario,
	compareRosters,
	type Preview,
	type Snapshot
} from '@nicelion/oneroster-generator';
import { dependencyOrder, generatorOperation } from './generator-operations';
import { bulkFiles, rosterRows, type Roster } from '#lib/roster.js';
import { exportFiles } from '#lib/export-selection.js';
import type { RosterRecordChange, RosterScenarioInput } from '#lib/roster-scenario.js';
import { RosterInputError, requireResult } from './district-roster';
import { planRosterDepartures } from './plan-roster-departures';
import { validateRosterOperationConflicts } from './roster-operation-conflicts';

export function applyRosterScenario(
	previous: Snapshot,
	input: RosterScenarioInput,
	modifiedAt: string
) {
	const source = rosterRows(previous.roster);
	const dates = { effectiveDate: input.effectiveDate, modifiedAt };
	if (!input.operations.length) throw new RosterInputError('Select at least one operation.');

	const operations = planRosterDepartures(source, input);
	validateRosterOperationConflicts(source, operations);
	const preview = requireResult(
		applyScenario(previous, {
			...dates,
			operations: dependencyOrder(operations).map(generatorOperation)
		})
	);
	return {
		dataset: rosterRows(preview.snapshot.roster),
		snapshot: preview.snapshot,
		operations,
		generatorScenario: preview.scenario,
		resolvedOperations: preview.resolvedOperations,
		summary: preview.summary,
		changes: displayChanges(preview.changes)
	};
}

export function rosterRecordChanges(source: Roster, next: Roster) {
	const { changes } = compareRosters(bulkFiles(source), bulkFiles(next));
	return displayChanges(changes);
}

function displayChanges(changes: Preview['changes']) {
	return exportFiles.flatMap((file) =>
		changes
			.filter((change) => change.file === file + '.csv')
			.map((change) => ({ ...change, file }) as RosterRecordChange)
	);
}
