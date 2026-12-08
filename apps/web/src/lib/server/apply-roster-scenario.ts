import { validateOneRosterDataset, type OneRosterDataset } from '@nicelion/oneroster-ts';
import { exportFiles, type ExportFile } from '#lib/export-selection.js';
import type {
	AccessChange,
	RosterRecordChange,
	RosterScenarioInput
} from '#lib/roster-scenario.js';
import { applyDistrictDeparture, selectDistrictDepartures } from './apply-district-departure';
import { advanceGrades, graduateStudents } from './apply-grade-progression';
import { applyRosterArrival } from './apply-roster-arrival';
import { copyClassSchedule, createSchoolYear } from './apply-school-year-scenario';
import { applyStaffRoleChange } from './apply-staff-role-change';
import { RosterInputError, validationMessage } from './district-roster';
import { applyClassEnrollmentChange, applySchoolTransfer } from './student-movements';

export function applyRosterScenario(source: OneRosterDataset, input: RosterScenarioInput) {
	if (!input.operations.length) throw new RosterInputError('Select at least one operation.');

	const dataset = structuredClone(source);
	const calendars = input.operations.filter((operation) => operation.kind === 'create-school-year');
	if (calendars.length > 1) throw new RosterInputError('Create only one school year per scenario.');
	const createdCalendar = calendars[0] && createSchoolYear(dataset, calendars[0]);
	const operations = input.operations.map((operation) => {
		switch (operation.kind) {
			case 'create-school-year':
				break;
			case 'copy-class-schedule':
				copyClassSchedule(dataset, operation, createdCalendar);
				break;
			case 'access':
				applyAccessChange(dataset, operation);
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
				applyStaffRoleChange(dataset, operation, input.effectiveDate);
				break;
			case 'departure': {
				const selectedUserIds = selectDistrictDepartures(dataset, operation, input.effectiveDate);
				applyDistrictDeparture(dataset, selectedUserIds, input.effectiveDate);
				return { ...operation, selectedUserIds };
			}
			case 'advance-grade':
				advanceGrades(source, dataset, operation, input.effectiveDate);
				break;
			case 'graduation':
				graduateStudents(source, dataset, operation, input.effectiveDate);
				break;
		}
		return operation;
	});

	const result = validateOneRosterDataset(dataset, {
		mode: 'bulk',
		allowExternalReferences: false
	});
	if (!result.valid) throw new RosterInputError(validationMessage(result.errors));
	return { dataset, operations };
}

function applyAccessChange(dataset: OneRosterDataset, operation: AccessChange) {
	const user = dataset.users.find(({ sourcedId }) => sourcedId === operation.userId);
	if (!user) throw new RosterInputError('Choose a user from this roster.');
	if (user.enabledUser === operation.enabledUser) {
		const access = operation.enabledUser === 'true' ? 'enabled' : 'disabled';
		throw new RosterInputError(
			`${user.givenName} ${user.familyName} already has access ${access}.`
		);
	}
	user.enabledUser = operation.enabledUser;
}

type RosterRow = OneRosterDataset[ExportFile][number];

export function rosterRecordChanges(source: OneRosterDataset, next: OneRosterDataset) {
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
