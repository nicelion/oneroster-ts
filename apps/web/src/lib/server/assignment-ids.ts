import type { OneRosterDataset, SourcedId } from '@nicelion/oneroster-ts';
import { exportFiles } from '#lib/export-selection.js';

export function nextAssignmentId(dataset: OneRosterDataset, assignment: 'role' | 'enrollment') {
	const used = new Set(exportFiles.flatMap((file) => dataset[file].map((row) => row.sourcedId)));
	for (let ordinal = 1; ; ordinal += 1) {
		const id = `scenario-${assignment}-${ordinal}` as SourcedId;
		if (!used.has(id)) return id;
	}
}
