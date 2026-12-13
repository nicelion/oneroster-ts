import type { Roster } from '#lib/roster.js';
import { exportFiles, type ExportFile } from '#lib/export-selection.js';
import type {
	AccessChange,
	RosterRecordChange,
	RosterScenarioInput
} from '#lib/roster-scenario.js';
import { applyClassPlacement } from './apply-class-placement';
import { applyDistrictDeparture } from './apply-district-departure';
import { advanceGrades } from './apply-grade-progression';
import { applyRosterArrival } from './apply-roster-arrival';
import { copyClassSchedule, createSchoolYear } from './apply-school-year-scenario';
import { applyStaffRoleChange } from './apply-staff-role-change';
import { RosterInputError, validateRoster } from './district-roster';
import { planRosterDepartures } from './plan-roster-departures';
import { applyClassEnrollmentChange, applySchoolTransfer } from './student-movements';
import { validateRosterOperationConflicts } from './roster-operation-conflicts';

export function applyRosterScenario(source: Roster, input: RosterScenarioInput) {
	if (!input.operations.length) throw new RosterInputError('Select at least one operation.');

	const { operations, departingUserIds } = planRosterDepartures(source, input);
	validateRosterOperationConflicts(source, operations);
	const dataset = structuredClone(source);
	const calendars = operations.filter((operation) => operation.kind === 'create-school-year');
	if (calendars.length > 1) throw new RosterInputError('Create only one school year per scenario.');
	const createdCalendar = calendars[0] && createSchoolYear(dataset, calendars[0]);
	for (const operation of operations) {
		if (operation.kind === 'copy-class-schedule') {
			copyClassSchedule(dataset, operation, createdCalendar);
		}
	}
	for (const operation of operations) {
		switch (operation.kind) {
			case 'create-school-year':
			case 'copy-class-schedule':
			case 'departure':
			case 'graduation':
				break;
			case 'access':
				applyAccessChange(dataset, operation);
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

	validateRoster(dataset);
	return { dataset, operations };
}

function applyAccessChange(dataset: Roster, operation: AccessChange) {
	const user = dataset.users.find(({ sourcedId }) => sourcedId === operation.userId);
	if (!user) throw new RosterInputError('Choose a user from this roster.');
	if (user.enabledUser === (operation.enabledUser === 'true')) {
		const access = operation.enabledUser === 'true' ? 'enabled' : 'disabled';
		throw new RosterInputError(
			`${user.givenName} ${user.familyName} already has access ${access}.`
		);
	}
	user.enabledUser = operation.enabledUser === 'true';
}

type RosterRow = Roster[ExportFile][number];

export function rosterRecordChanges(source: Roster, next: Roster) {
	return exportFiles.flatMap((file) => {
		const afterById = new Map<string, RosterRow>(next[file].map((row) => [row.sourcedId, row]));
		const changes: RosterRecordChange[] = [];
		for (const before of source[file]) {
			const after = afterById.get(before.sourcedId);
			afterById.delete(before.sourcedId);
			if (JSON.stringify(before) !== JSON.stringify(after)) {
				changes.push({ file, sourcedId: before.sourcedId, before, after } as RosterRecordChange);
			}
		}
		for (const [sourcedId, after] of afterById) {
			changes.push({ file, sourcedId, after } as RosterRecordChange);
		}
		return changes;
	});
}
