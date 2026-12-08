import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseOneRoster12BulkZip } from '@nicelion/oneroster-ts';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { defaultCalendar, type DistrictProfile } from '#lib/district-profile.js';
import { createDistrictProfile, listDistrictProfiles } from './district-profiles';
import { generateDistrictBaseline } from './district-roster';
import { getExportZip, readExportPreview, saveBaseline, saveBulkExport } from './roster-exports';

let directory: string;

beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), 'oneroster-bulk-'));
	vi.stubEnv('ONEROSTER_WEB_DB', join(directory, 'districts.sqlite'));
});

afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(directory, { recursive: true, force: true });
});

function saveDistrict() {
	const schoolCounts = {
		studentsPerSchool: 1,
		teachersPerSchool: 1,
		adminsPerSchool: 0,
		parentsPerStudent: 1,
		coursesPerSchool: 1,
		classesPerSchool: 1
	};
	const profile: DistrictProfile = {
		name: 'Cedar Valley',
		sourcedId: '',
		seed: 11,
		schools: [
			{ name: 'Cedar North', sourcedId: '', counts: schoolCounts },
			{ name: 'Cedar South', sourcedId: '', counts: schoolCounts }
		],
		calendar: defaultCalendar,
		idPrefixes: {},
		emailTemplates: {}
	};
	createDistrictProfile(profile);
	const [{ id }] = listDistrictProfiles();
	const baseline = generateDistrictBaseline(profile);
	saveBaseline(id, baseline);
	return { id, baseline };
}

test('a complete Bulk export can use a specified saved Roster snapshot', () => {
	const { id, baseline } = saveDistrict();
	const exportId = saveBulkExport(id, undefined, 1);
	const archive = getExportZip(id, exportId)!;
	const parsed = parseOneRoster12BulkZip(archive.zip);

	expect(parsed.valid).toBe(true);
	if (!parsed.valid) return;
	expect(parsed.dataset.orgs).toEqual(baseline.orgs);
	expect(parsed.dataset.enrollments).toEqual(baseline.enrollments);
	expect(readExportPreview(id, exportId, null, 1, '')?.archive.revision).toBe(1);
	expect(() => saveBulkExport(id, undefined, 2)).toThrow('Roster revision 2 not found.');
});
