import type { DatabaseSync } from 'node:sqlite';
import type { OneRosterDataset } from '@nicelion/oneroster-ts';
import type { FileCounts } from '#lib/export-selection.js';
import type { RosterOperation, RosterScenario } from '#lib/roster-scenario.js';
import { withDatabase } from './district-profiles';

type RevisionRow = {
	revision: number;
	sourceRevision: number | null;
	effectiveDate: string | null;
	modifiedAt: string | null;
	operations: string | null;
};

const revisionColumns = `
	snapshots.revision, scenarios.source_revision AS sourceRevision,
	scenarios.effective_date AS effectiveDate, scenarios.modified_at AS modifiedAt, scenarios.operations
`;

const revisionsFrom = `
	FROM roster_snapshots AS snapshots
	LEFT JOIN roster_scenarios AS scenarios USING (district_id, revision)
	WHERE snapshots.district_id = ?
`;

function revisionInfo(row: RevisionRow): { revision: number; scenario?: RosterScenario } {
	const { revision, sourceRevision, effectiveDate, modifiedAt, operations } = row;
	if (
		sourceRevision === null ||
		effectiveDate === null ||
		modifiedAt === null ||
		operations === null
	) {
		return { revision };
	}
	return {
		revision,
		scenario: {
			sourceRevision,
			effectiveDate,
			modifiedAt,
			operations: JSON.parse(operations) as RosterOperation[]
		}
	};
}

export function listRosterRevisions(districtId: string) {
	return withDatabase((db) => {
		const rows = db
			.prepare(`SELECT ${revisionColumns} ${revisionsFrom} ORDER BY snapshots.revision DESC`)
			.all(districtId) as RevisionRow[];
		return rows.map(revisionInfo);
	});
}

export function getRosterSnapshot(districtId: string, revision?: number) {
	return withDatabase((db) => readRosterSnapshot(db, districtId, revision));
}

export function readRosterSnapshot(db: DatabaseSync, districtId: string, revision?: number) {
	const columns = `SELECT ${revisionColumns}, snapshots.dataset, snapshots.file_counts AS counts`;
	const row = (
		revision === undefined
			? db
					.prepare(`${columns} ${revisionsFrom} ORDER BY snapshots.revision DESC LIMIT 1`)
					.get(districtId)
			: db
					.prepare(`${columns} ${revisionsFrom} AND snapshots.revision = ?`)
					.get(districtId, revision)
	) as (RevisionRow & { dataset: string; counts: string }) | undefined;
	if (!row) return;
	return {
		...revisionInfo(row),
		dataset: JSON.parse(row.dataset) as OneRosterDataset,
		counts: JSON.parse(row.counts) as FileCounts
	};
}
