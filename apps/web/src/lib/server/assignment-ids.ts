import type { Roster } from '#lib/roster.js';
import { exportFiles } from '#lib/export-selection.js';

export function nextAssignmentId(dataset: Roster, assignment: 'role' | 'enrollment') {
	const used = new Set(exportFiles.flatMap((file) => dataset[file].map((row) => row.sourcedId)));
	for (let ordinal = 1; ; ordinal += 1) {
		const id = `scenario-${assignment}-${ordinal}`;
		if (!used.has(id)) return id;
	}
}
