import { randomUUID } from 'node:crypto';
import {
	createOneRoster12BulkZip,
	parseOneRoster12BulkZip,
	type OneRosterDataset
} from '@nicelion/oneroster-ts';
import {
	exportFiles,
	resolveExportFiles,
	type ExportFile,
	type FileCounts
} from '#lib/export-selection.js';
import { withDatabase } from './district-profiles';
import { RosterInputError, validationMessage } from './district-roster';

export function saveBaseline(districtId: string, dataset: OneRosterDataset) {
	const counts = Object.fromEntries(exportFiles.map((file) => [file, dataset[file].length]));
	withDatabase((db) => {
		db.prepare(
			`INSERT INTO roster_snapshots (district_id, revision, dataset, file_counts)
			 VALUES (?, 1, ?, ?) ON CONFLICT(district_id, revision) DO NOTHING`
		).run(districtId, JSON.stringify(dataset), JSON.stringify(counts));
	});
}

export function getBaselineCounts(districtId: string): FileCounts | undefined {
	return withDatabase((db) => {
		const row = db
			.prepare('SELECT file_counts FROM roster_snapshots WHERE district_id = ? AND revision = 1')
			.get(districtId);
		return row ? (JSON.parse(String(row.file_counts)) as FileCounts) : undefined;
	});
}

export function listExports(districtId: string) {
	return withDatabase(
		(db) =>
			db
				.prepare(
					`SELECT id, filename, created_at AS createdAt, source_revision AS revision
		 FROM roster_exports WHERE district_id = ? ORDER BY created_at DESC, rowid DESC`
				)
				.all(districtId) as { id: string; filename: string; createdAt: string; revision: number }[]
	);
}

function getExportSource(districtId: string, revision?: number) {
	const source = withDatabase((db) =>
		db
			.prepare(
				`SELECT revision, dataset FROM roster_snapshots
		 WHERE district_id = ? AND (? IS NULL OR revision = ?) ORDER BY revision DESC LIMIT 1`
			)
			.get(districtId, revision ?? null, revision ?? null)
	);
	if (!source) {
		throw new RosterInputError(
			revision === undefined
				? 'Generate the baseline roster first.'
				: `Roster revision ${revision} not found.`
		);
	}
	return {
		revision: Number(source.revision),
		dataset: JSON.parse(String(source.dataset)) as OneRosterDataset
	};
}

export function saveBulkExport(districtId: string, requested?: ExportFile[], revision?: number) {
	const source = getExportSource(districtId, revision);
	const { dataset } = source;
	if (requested) {
		const included = resolveExportFiles(requested);
		if (!included.size) throw new RosterInputError('Select at least one file with roster records.');
		for (const file of included) {
			if (dataset[file].length === 0) {
				throw new RosterInputError(`${file}.csv has no records in this roster.`);
			}
		}
		for (const file of exportFiles) {
			if (!included.has(file)) dataset[file] = [];
		}
	}

	const district = dataset.orgs.find((org) => org.type === 'district');
	const districtSlug =
		(district?.name ?? '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '')
			.slice(0, 80) || 'district';
	const zip = createOneRoster12BulkZip(dataset, {
		systemName: district?.name,
		systemCode: district?.sourcedId
	}).toBuffer();
	const parsed = parseOneRoster12BulkZip(zip);
	if (!parsed.valid) throw new RosterInputError(validationMessage(parsed.errors));

	const id = randomUUID();
	const createdAt = new Date().toISOString();
	const filename = `${districtSlug}-bulk-${id.slice(0, 8)}.zip`;
	withDatabase((db) => {
		db.exec('BEGIN');
		try {
			db.prepare(
				`INSERT INTO roster_exports (id, district_id, source_revision, created_at, filename, zip)
				 VALUES (?, ?, ?, ?, ?, ?)`
			).run(id, districtId, source.revision, createdAt, filename, zip);
			const insertFile = db.prepare(
				`INSERT INTO export_files (export_id, position, name, headers, row_count) VALUES (?, ?, ?, ?, ?)`
			);
			const insertRow = db.prepare(
				`INSERT INTO export_rows (export_id, file, row_number, cells) VALUES (?, ?, ?, ?)`
			);
			for (const [position, file] of parsed.files.entries()) {
				insertFile.run(id, position, file.name, JSON.stringify(file.headers), file.rows.length);
				for (const [index, row] of file.rows.entries()) {
					insertRow.run(
						id,
						file.name,
						index,
						JSON.stringify(file.headers.map((header) => row[header]))
					);
				}
			}
			db.exec('COMMIT');
		} catch (error) {
			db.exec('ROLLBACK');
			throw error;
		}
	});
	return id;
}

const pageSize = 100;

export function readExportPreview(
	districtId: string,
	id: string,
	requestedFile: string | null,
	requestedPage: number,
	search: string
) {
	return withDatabase((db) => {
		const archive = db
			.prepare(
				`SELECT filename, created_at AS createdAt, source_revision AS revision
			 FROM roster_exports WHERE id = ? AND district_id = ?`
			)
			.get(id, districtId) as { filename: string; createdAt: string; revision: number } | undefined;
		if (!archive) return;
		const files = db
			.prepare(
				`SELECT name, headers, row_count AS rowCount
			 FROM export_files WHERE export_id = ? ORDER BY position`
			)
			.all(id) as { name: string; headers: string; rowCount: number }[];
		const file = requestedFile ? files.find(({ name }) => name === requestedFile) : files[0];
		if (!file) return;
		const filter = `export_id = ? AND file = ? AND EXISTS
			(SELECT 1 FROM json_each(cells) WHERE instr(lower(value), lower(?)) > 0)`;
		const matching = search
			? Number(
					db
						.prepare(`SELECT count(*) AS count FROM export_rows WHERE ${filter}`)
						.get(id, file.name, search)?.count
				)
			: file.rowCount;
		const pageCount = Math.max(1, Math.ceil(matching / pageSize));
		const page = Math.min(requestedPage, pageCount);
		const offset = (page - 1) * pageSize;
		const rows = search
			? db
					.prepare(
						`SELECT cells FROM export_rows WHERE ${filter} ORDER BY row_number LIMIT ? OFFSET ?`
					)
					.all(id, file.name, search, pageSize, offset)
			: db
					.prepare(
						`SELECT cells FROM export_rows WHERE export_id = ? AND file = ? AND row_number >= ?
					 ORDER BY row_number LIMIT ?`
					)
					.all(id, file.name, offset, pageSize);
		return {
			archive,
			files: files.map(({ name, rowCount }) => ({ name, rowCount })),
			file: file.name,
			headers: JSON.parse(file.headers) as string[],
			rows: rows.map(({ cells }) => JSON.parse(String(cells)) as string[]),
			rowCount: file.rowCount,
			matching,
			page,
			pageCount,
			pageSize,
			search
		};
	});
}

export function getExportZip(districtId: string, id: string) {
	return withDatabase(
		(db) =>
			db
				.prepare('SELECT filename, zip FROM roster_exports WHERE id = ? AND district_id = ?')
				.get(id, districtId) as { filename: string; zip: Uint8Array<ArrayBuffer> } | undefined
	);
}
