import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { DistrictProfile } from '#lib/district-profile.js';

function withDatabase<Result>(operation: (database: DatabaseSync) => Result): Result {
	const filename = resolve(process.env.ONEROSTER_WEB_DB || '.data/districts.sqlite');
	mkdirSync(dirname(filename), { recursive: true });
	const database = new DatabaseSync(filename);
	try {
		database.exec(`
			PRAGMA busy_timeout = 5000;
			CREATE TABLE IF NOT EXISTS district_profiles (
				id TEXT PRIMARY KEY NOT NULL,
				name TEXT NOT NULL,
				settings TEXT NOT NULL CHECK (json_valid(settings))
			) STRICT;
		`);
		return operation(database);
	} finally {
		database.close();
	}
}

export function listDistrictProfiles() {
	return withDatabase(
		(database) =>
			database
				.prepare(
					`
				SELECT id, name, json_array_length(settings, '$.schools') AS schoolCount
				FROM district_profiles
				ORDER BY name COLLATE NOCASE, id
			`
				)
				.all() as { id: string; name: string; schoolCount: number }[]
	);
}

export function getDistrictProfile(id: string): DistrictProfile | undefined {
	return withDatabase((database) => {
		const row = database
			.prepare('SELECT name, settings FROM district_profiles WHERE id = ?')
			.get(id);
		if (!row) return undefined;
		const settings = JSON.parse(String(row.settings)) as Omit<DistrictProfile, 'name'>;
		return { ...settings, name: String(row.name) };
	});
}

export function createDistrictProfile({ name, ...settings }: DistrictProfile): void {
	withDatabase((database) => {
		database
			.prepare('INSERT INTO district_profiles (id, name, settings) VALUES (?, ?, ?)')
			.run(randomUUID(), name, JSON.stringify(settings));
	});
}

export function updateDistrictProfile(id: string, { name, ...settings }: DistrictProfile): boolean {
	return withDatabase((database) => {
		const result = database
			.prepare('UPDATE district_profiles SET name = ?, settings = ? WHERE id = ?')
			.run(name, JSON.stringify(settings), id);
		return result.changes > 0;
	});
}
