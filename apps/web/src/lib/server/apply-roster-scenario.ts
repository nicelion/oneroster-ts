import {
	applyScenario,
	compareRosters,
	restoreRevision,
	type Snapshot,
	type Operation
} from '@nicelion/oneroster-generator';
import { dependencyOrder, generatorOperation } from './generator-operations';
import { bulkFiles, rosterRows, type Roster } from '#lib/roster.js';
import { exportFiles } from '#lib/export-selection.js';
import type { RosterRecordChange, RosterScenarioInput } from '#lib/roster-scenario.js';
import { applyClassPlacement } from './apply-class-placement';
import { applyDistrictDeparture } from './apply-district-departure';
import { advanceGrades } from './apply-grade-progression';
import { applyRosterArrival } from './apply-roster-arrival';
import { copyClassSchedule, createSchoolYear } from './apply-school-year-scenario';
import { applyStaffRoleChange } from './apply-staff-role-change';
import { RosterInputError, requireResult } from './district-roster';
import { planRosterDepartures } from './plan-roster-departures';
import { applyClassEnrollmentChange, applySchoolTransfer } from './student-movements';
import { validateRosterOperationConflicts } from './roster-operation-conflicts';

export function applyRosterScenario(
	previous: Snapshot,
	input: RosterScenarioInput,
	modifiedAt: string
) {
	const source = rosterRows(previous.roster);
	const dates = { effectiveDate: input.effectiveDate, modifiedAt };
	if (!input.operations.length) throw new RosterInputError('Select at least one operation.');

	const { operations, departingUserIds } = planRosterDepartures(source, input);
	validateRosterOperationConflicts(source, operations);
	const ordered = dependencyOrder(operations);
	const translated = ordered.map(generatorOperation);
	if (translated.every((op): op is Operation => !!op)) {
		const preview = requireResult(applyScenario(previous, { ...dates, operations: translated }));
		return {
			dataset: rosterRows(preview.snapshot.roster),
			snapshot: preview.snapshot,
			operations,
			generatorScenario: preview.scenario,
			resolvedOperations: preview.resolvedOperations
		};
	}
	// Until every form has a generator operation, stage legacy changes locally.
	// Only the final revision, linked directly to the saved source, may be persisted.
	let dataset = structuredClone(source);
	let config = previous.config;
	const collect = () =>
		requireResult(
			restoreRevision({ ...previous.roster, ...bulkFiles(dataset) }, config, { previous, ...dates })
		);
	const legacy = ordered.filter((_, index) => !translated[index]);
	const calendars = legacy.filter((operation) => operation.kind === 'create-school-year');
	if (calendars.length > 1) throw new RosterInputError('Create only one school year per scenario.');
	const createdCalendar = calendars[0] && createSchoolYear(dataset, calendars[0]);
	for (const operation of legacy) {
		if (operation.kind === 'copy-class-schedule') {
			copyClassSchedule(dataset, operation, createdCalendar);
		}
	}
	for (const [index, operation] of ordered.entries()) {
		const step = translated[index];
		if (step) {
			const proposal = requireResult(applyScenario(collect(), { ...dates, operations: [step] }));
			dataset = structuredClone(rosterRows(proposal.snapshot.roster));
			config = proposal.snapshot.config;
			continue;
		}
		switch (operation.kind) {
			case 'create-school-year':
			case 'copy-class-schedule':
			case 'departure':
			case 'graduation':
				break;

			case 'class-placement':
				applyClassPlacement(source, dataset, operation, input.effectiveDate);
				break;
			case 'class-enrollment-change':
				applyClassEnrollmentChange(dataset, operation, input.effectiveDate);
				break;
			case 'school-transfer':
				applySchoolTransfer(dataset, operation, input.effectiveDate);
				break;
			case 'arrival':
				applyRosterArrival(dataset, operation, input.effectiveDate);
				break;
			case 'staff-role-change':
				applyStaffRoleChange(source, dataset, operation, input.effectiveDate);
				break;
			case 'advance-grade':
				advanceGrades(source, dataset, operation, input.effectiveDate);
				break;
		}
	}
	if (departingUserIds.length)
		applyDistrictDeparture(dataset, departingUserIds, input.effectiveDate);

	return { dataset, snapshot: collect(), operations };
}

export function rosterRecordChanges(source: Roster, next: Roster) {
	const { changes } = compareRosters(bulkFiles(source), bulkFiles(next));
	return exportFiles.flatMap((file) =>
		changes
			.filter((change) => change.file === file + '.csv')
			.map((change) => ({ ...change, file }) as RosterRecordChange)
	);
}
