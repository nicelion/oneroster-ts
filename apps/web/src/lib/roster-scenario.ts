import type { EnabledUser, OneRosterDataset } from '@nicelion/oneroster-ts';
import type { ExportFile } from './export-selection.js';
import type { CopyClassSchedule, CreateSchoolYear } from './school-year-scenario.js';

export type AccessChange = {
	kind: 'access';
	userId: string;
	enabledUser: EnabledUser;
};

export type RosterOperation = AccessChange | CreateSchoolYear | CopyClassSchedule;

export type RosterScenarioInput = {
	effectiveDate: string;
	operations: readonly RosterOperation[];
};

export type RosterScenario = RosterScenarioInput & {
	sourceRevision: number;
	modifiedAt: string;
};

export type RosterRecordChange = {
	[File in ExportFile]: {
		file: File;
		sourcedId: string;
		before?: OneRosterDataset[File][number];
		after?: OneRosterDataset[File][number];
	};
}[ExportFile];
