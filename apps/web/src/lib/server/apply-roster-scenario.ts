import { validateOneRosterDataset, type OneRosterDataset } from '@nicelion/oneroster-ts';
import { exportFiles, type ExportFile } from '#lib/export-selection.js';
import type {
	AccessChange,
	RosterRecordChange,
	RosterScenarioInput
} from '#lib/roster-scenario.js';
import { copyClassSchedule, createSchoolYear } from './apply-school-year-scenario';
import { RosterInputError, validationMessage } from './district-roster';

export function applyRosterScenario(source: OneRosterDataset, input: RosterScenarioInput) {
	if (!input.operations.length) throw new RosterInputError('Select at least one operation.');

	const dataset = structuredClone(source);
	const calendars = input.operations.filter((operation) => operation.kind === 'create-school-year');
	if (calendars.length > 1) throw new RosterInputError('Create only one school year per scenario.');
	const createdCalendar = calendars[0] && createSchoolYear(dataset, calendars[0]);
	for (const operation of input.operations) {
		switch (operation.kind) {
			case 'create-school-year':
				break;
			case 'copy-class-schedule':
				copyClassSchedule(dataset, operation, createdCalendar);
				break;
			case 'access':
				applyAccessChange(dataset, operation);
				break;
		}
	}

	const result = validateOneRosterDataset(dataset, {
		mode: 'bulk',
		allowExternalReferences: false
	});
	if (!result.valid) throw new RosterInputError(validationMessage(result.errors));
	return dataset;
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
