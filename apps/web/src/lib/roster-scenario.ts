import type { EnabledUser, OneRosterDataset } from '@nicelion/oneroster-ts';
import type { DistrictDeparture } from './district-departure.js';
import type { ExportFile } from './export-selection.js';
import type { GradeAdvancement, Graduation } from './grade-progression.js';

export type AccessChange = {
	kind: 'access';
	userId: string;
	enabledUser: EnabledUser;
};

export type RosterOperation = AccessChange | DistrictDeparture | GradeAdvancement | Graduation;

export type RosterScenarioInput = {
	effectiveDate: string;
	operations: readonly RosterOperation[];
};

type SavedRosterOperation =
	| Exclude<RosterOperation, DistrictDeparture>
	| (DistrictDeparture & { selectedUserIds: readonly string[] });

export type RosterScenario = Omit<RosterScenarioInput, 'operations'> & {
	operations: readonly SavedRosterOperation[];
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
