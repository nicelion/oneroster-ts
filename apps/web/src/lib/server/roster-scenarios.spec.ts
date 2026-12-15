import { applyScenario, generateBaseline } from '@nicelion/oneroster-generator';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseRoster } from '../../../tests/parse-roster';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { defaultCalendar, type DistrictProfile } from '#lib/district-profile.js';
import {
	createDistrictProfile,
	getDistrictProfile,
	listDistrictProfiles
} from './district-profiles';
import { generateDistrictBaseline, districtConfig } from './district-roster';
import { getExportZip, readExportPreview, saveBaseline, saveBulkExport } from './roster-exports';
import { previewRosterScenario, saveRosterScenario } from './roster-scenarios';
import { getRosterSnapshot, listRosterRevisions } from './roster-snapshots';

let directory: string;

beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), 'oneroster-scenarios-'));
	vi.stubEnv('ONEROSTER_WEB_DB', join(directory, 'districts.sqlite'));
});

afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(directory, { recursive: true, force: true });
});

function createBaseline() {
	const counts = {
		studentsPerSchool: 2,
		teachersPerSchool: 1,
		adminsPerSchool: 0,
		parentsPerStudent: 0,
		coursesPerSchool: 1,
		classesPerSchool: 1
	};
	const profile: DistrictProfile = {
		name: 'Pine Valley Schools',
		seed: 314,
		sourcedId: 'pine-valley',
		schools: [
			{ name: 'Pine Elementary', sourcedId: 'pine-elementary', counts },
			{ name: 'Pine Middle', sourcedId: 'pine-middle', counts }
		],
		calendar: defaultCalendar,
		idPrefixes: {},
		emailTemplates: {}
	};
	createDistrictProfile(profile);
	const [{ id }] = listDistrictProfiles();
	saveBaseline(id, generateDistrictBaseline(profile));
	const baseline = getRosterSnapshot(id)!;
	const teacher = baseline.dataset.users.find(
		(user) => user.sourcedId === 'teacher-2' && user.primaryOrgSourcedId === 'pine-middle'
	)!;
	return { id, profile, baseline, teacher };
}

function downloadRoster(id: string, exportId: string) {
	const zip = getExportZip(id, exportId)!.zip;
	const parsed = parseRoster(zip);
	return { zip, dataset: parsed };
}

test('previews, saves, reopens, and exports a dated access-only change for a teacher', () => {
	const { id, profile, baseline, teacher } = createBaseline();
	const baselineExport = saveBulkExport(id, undefined, 1);
	const before = downloadRoster(id, baselineExport).dataset;
	const operations = [{ kind: 'access', userId: teacher.sourcedId, enabledUser: 'false' }] as const;
	const effectiveDate = '2026-10-01';
	const modifiedAt = '2026-12-01T18:30:00.000Z';
	const preview = previewRosterScenario(id, { effectiveDate, operations }, modifiedAt);

	const generated = generateBaseline(districtConfig(profile));
	if (!generated.valid) throw Error('Expected a valid baseline');
	expect(baseline.snapshot).toEqual(generated.data);
	const transition = applyScenario(generated.data, { effectiveDate, modifiedAt, operations });
	if (!transition.valid) throw Error('Expected a valid proposal');
	expect(preview.snapshot).toEqual(transition.data.snapshot);
	expect(preview).toMatchObject({ sourceRevision: 1, effectiveDate, modifiedAt, operations });
	expect(preview.changes).toEqual([
		{
			file: 'users',
			sourcedId: teacher.sourcedId,
			before: teacher,
			after: { ...teacher, enabledUser: false }
		}
	]);
	expect(listRosterRevisions(id)).toEqual([{ revision: 1 }]);

	const revision = saveRosterScenario(id, preview.token);
	expect(revision).toBe(2);
	expect(getDistrictProfile(id)).toEqual(profile);
	const reopened = getRosterSnapshot(id)!;
	expect(reopened.snapshot).toEqual(transition.data.snapshot);
	expect(reopened.generatorScenario).toEqual(transition.data.scenario);
	expect(reopened.resolvedOperations).toEqual(operations);
	expect(reopened.historicalSettingsUnknown).toBe(false);
	expect(reopened).toMatchObject({
		revision: 2,
		scenario: { sourceRevision: 1, effectiveDate, modifiedAt, operations }
	});
	expect(reopened.dataset.users).toContainEqual({ ...teacher, enabledUser: false });
	expect(reopened.dataset.roles).toEqual(baseline.dataset.roles);
	expect(reopened.dataset.enrollments).toEqual(baseline.dataset.enrollments);
	expect(getRosterSnapshot(id, 1)).toEqual(baseline);

	const exportId = saveBulkExport(id, undefined, revision);
	expect(readExportPreview(id, exportId, 'users.csv', 1, teacher.sourcedId)?.archive.revision).toBe(
		2
	);
	const after = downloadRoster(id, exportId);
	expect(after.dataset).toEqual({
		...before,
		users: before.users.map((user) =>
			user.sourcedId === teacher.sourcedId ? { ...user, enabledUser: false } : user
		)
	});
	expect(getExportZip(id, exportId)?.zip).toEqual(after.zip);
});

test('requires a refreshed preview and re-enables the same teacher without rewriting history', () => {
	const { id, baseline, teacher } = createBaseline();
	const disabled = { kind: 'access', userId: teacher.sourcedId, enabledUser: 'false' } as const;
	const enabled = { ...disabled, enabledUser: 'true' } as const;
	const effectiveDate = '2026-10-02';
	const modifiedAt = '2026-12-02T12:00:00.000Z';

	const first = previewRosterScenario(id, { effectiveDate, operations: [disabled] }, modifiedAt);
	const stale = previewRosterScenario(
		id,
		{ effectiveDate: '2026-10-03', operations: [disabled] },
		modifiedAt
	);
	expect(saveRosterScenario(id, first.token)).toBe(2);
	expect(() => saveRosterScenario(id, stale.token)).toThrow('The roster revision changed.');
	expect(() =>
		previewRosterScenario(id, { effectiveDate: '2026-10-01', operations: [enabled] }, modifiedAt)
	).toThrow('Choose an Effective date on or after 2026-10-02.');

	expect(listRosterRevisions(id).map(({ revision }) => revision)).toEqual([2, 1]);
	const next = previewRosterScenario(id, { effectiveDate, operations: [enabled] }, modifiedAt);
	expect(next.changes).toEqual([
		{
			file: 'users',
			sourcedId: teacher.sourcedId,
			before: { ...teacher, enabledUser: false },
			after: teacher
		}
	]);
	expect(saveRosterScenario(id, next.token)).toBe(3);
	expect(getRosterSnapshot(id)?.dataset).toEqual(baseline.dataset);
	const historical = saveBulkExport(id, undefined, 2);
	expect(downloadRoster(id, historical).dataset.users).toContainEqual(
		expect.objectContaining({ sourcedId: teacher.sourcedId, enabledUser: false })
	);
});
