import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseOneRoster12BulkZip } from '@nicelion/oneroster-ts';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { defaultCalendar, type DistrictProfile } from '#lib/district-profile.js';
import { createDistrictProfile, listDistrictProfiles } from './district-profiles';
import { generateDistrictBaseline } from './district-roster';
import {
	getBulkOmissionUsers,
	getExportZip,
	listExports,
	previewBulkOmission,
	readExportPreview,
	saveBaseline,
	saveBulkExport,
	saveBulkOmission
} from './roster-exports';
import { previewRosterScenario, saveRosterScenario } from './roster-scenarios';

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

test('an ordinary Bulk export must contain a user before they can be omitted', () => {
	const { id, baseline } = saveDistrict();
	const [user] = baseline.users;
	const orgExport = saveBulkExport(id, ['orgs'], 1);

	expect(getBulkOmissionUsers(id, 1)).toEqual([]);
	expect(() => previewBulkOmission(id, 1, user.sourcedId)).toThrow('saved ordinary Bulk export');
	expect(() => saveBulkOmission(id, 1, user.sourcedId)).toThrow('saved ordinary Bulk export');
	expect(listExports(id).map(({ id }) => id)).toEqual([orgExport]);
});

test('a Bulk omission test removes one published user and preserves the saved Roster snapshot', () => {
	const { id, baseline } = saveDistrict();
	const student = baseline.users.find(({ role }) => role === 'student')!;
	const agent = baseline.users.find(({ sourcedId }) => sourcedId === student.agentSourcedIds[0])!;
	const role = baseline.roles.find(({ userSourcedId }) => userSourcedId === student.sourcedId)!;
	const enrollment = baseline.enrollments.find(
		({ userSourcedId }) => userSourcedId === student.sourcedId
	)!;
	saveBulkExport(id, undefined, 1);
	const teacher = baseline.users.find(({ role }) => role === 'teacher')!;
	const accessChange = previewRosterScenario(
		id,
		{
			effectiveDate: '2026-10-01',
			operations: [{ kind: 'access', userId: teacher.sourcedId, enabledUser: 'false' }]
		},
		'2026-12-01T18:30:00.000Z'
	);
	const revision = saveRosterScenario(id, accessChange.token);
	expect(revision).toBe(2);

	expect(getBulkOmissionUsers(id, revision).map(({ sourcedId }) => sourcedId)).toContain(
		student.sourcedId
	);
	const preview = previewBulkOmission(id, revision, student.sourcedId);
	expect(preview).toMatchObject({
		user: { sourcedId: student.sourcedId },
		omitted: [
			{ file: 'users', sourcedId: student.sourcedId },
			{ file: 'roles', sourcedId: role.sourcedId },
			{ file: 'enrollments', sourcedId: enrollment.sourcedId }
		],
		agentReferences: [{ sourcedId: agent.sourcedId, before: [student.sourcedId], after: [] }]
	});
	const omissionId = saveBulkOmission(id, revision, student.sourcedId);
	const omissionZip = getExportZip(id, omissionId)!.zip;
	const parsed = parseOneRoster12BulkZip(omissionZip);
	expect(parsed.valid).toBe(true);
	if (!parsed.valid) return;
	expect(parsed.dataset.users).toHaveLength(5);
	expect(parsed.dataset.users).toContainEqual({ ...teacher, enabledUser: 'false' });
	expect(parsed.dataset.users.some(({ sourcedId }) => sourcedId === student.sourcedId)).toBe(false);
	expect(
		parsed.dataset.roles.some(({ userSourcedId }) => userSourcedId === student.sourcedId)
	).toBe(false);
	expect(
		parsed.dataset.enrollments.some(({ userSourcedId }) => userSourcedId === student.sourcedId)
	).toBe(false);
	expect(parsed.dataset.users.find(({ sourcedId }) => sourcedId === agent.sourcedId)).toMatchObject(
		{
			agentSourcedIds: []
		}
	);
	const files = parsed.files.filter(({ name }) => name !== 'manifest.csv');
	expect(files.every(({ rows }) => rows.every((row) => !row.status && !row.dateLastModified))).toBe(
		true
	);
	const manifestBulkFiles = parsed.files
		.find(({ name }) => name === 'manifest.csv')!
		.rows.filter(({ value }) => value === 'bulk')
		.map(({ propertyName }) => `${propertyName.slice(5)}.csv`)
		.sort();
	expect(manifestBulkFiles).toEqual(files.map(({ name }) => name).sort());

	const controlId = saveBulkExport(id, undefined, revision);
	const control = parseOneRoster12BulkZip(getExportZip(id, controlId)!.zip);
	expect(control.valid).toBe(true);
	if (!control.valid) return;
	expect(control.dataset.users).toContainEqual(student);
	expect(control.dataset.users).toContainEqual({ ...teacher, enabledUser: 'false' });
	expect(control.dataset.users).toContainEqual(agent);
	expect(control.dataset.roles).toContainEqual(role);
	expect(control.dataset.enrollments).toContainEqual(enrollment);
	expect(readExportPreview(id, omissionId, null, 1, '')?.archive).toMatchObject({
		revision,
		omission: preview
	});
	expect(getExportZip(id, omissionId)?.zip).toEqual(omissionZip);
});
