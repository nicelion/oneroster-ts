import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseOneRoster12BulkZip } from '@nicelion/oneroster-ts';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { defaultCalendar, type DistrictProfile } from '#lib/district-profile.js';
import type { StaffRoleChange } from '#lib/staff-role-change.js';
import { createDistrictProfile, listDistrictProfiles } from './district-profiles';
import { generateDistrictBaseline } from './district-roster';
import { getExportZip, saveBaseline, saveBulkExport } from './roster-exports';
import { previewRosterScenario, saveRosterScenario } from './roster-scenarios';
import { getRosterSnapshot, listRosterRevisions } from './roster-snapshots';

let directory: string;
const effectiveDate = '2026-10-15';
const modifiedAt = '2026-12-01T18:30:00.000Z';

beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), 'oneroster-staff-role-changes-'));
	vi.stubEnv('ONEROSTER_WEB_DB', join(directory, 'districts.sqlite'));
});

afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(directory, { recursive: true, force: true });
});

function createBaseline() {
	const counts = {
		studentsPerSchool: 4,
		teachersPerSchool: 1,
		adminsPerSchool: 1,
		parentsPerStudent: 0,
		coursesPerSchool: 1,
		classesPerSchool: 3
	};
	const profile: DistrictProfile = {
		name: 'Pine Valley Schools',
		seed: 314,
		sourcedId: 'pine-valley',
		schools: [
			{ name: 'Pine North', sourcedId: 'pine-north', counts },
			{ name: 'Pine South', sourcedId: 'pine-south', counts }
		],
		calendar: defaultCalendar,
		idPrefixes: {},
		emailTemplates: {}
	};
	createDistrictProfile(profile);
	const [{ id }] = listDistrictProfiles();
	const baseline = generateDistrictBaseline(profile);
	const user = baseline.users.find(({ sourcedId }) => sourcedId === 'teacher-1')!;
	const sourceRole = baseline.roles.find(({ userSourcedId }) => userSourcedId === user.sourcedId)!;
	const [ending, continuing, historical] = baseline.enrollments.filter(
		({ userSourcedId, role }) => userSourcedId === user.sourcedId && role === 'teacher'
	);
	user.enabledUser = 'false';
	sourceRole.endDate = '2027-06-01';
	historical.endDate = '2026-09-30';
	saveBaseline(id, baseline);
	const operation: StaffRoleChange = {
		kind: 'staff-role-change',
		userId: user.sourcedId,
		sourceRoleId: sourceRole.sourcedId,
		replacementRole: 'siteAdministrator',
		teachingAssignments: [
			{ enrollmentId: ending.sourcedId, action: 'end' },
			{ enrollmentId: continuing.sourcedId, action: 'continue' }
		]
	};
	return { id, baseline, user, sourceRole, ending, continuing, historical, operation };
}

test('previews and exports a teacher becoming a site administrator with selected teaching assignments', () => {
	const { id, baseline, user, sourceRole, ending, continuing, historical, operation } =
		createBaseline();
	const preview = previewRosterScenario(id, { effectiveDate, operations: [operation] }, modifiedAt);
	const newRole = preview.changes.find(({ file, before }) => file === 'roles' && !before)?.after;
	expect(newRole).toMatchObject({
		role: 'siteAdministrator',
		roleType: sourceRole.roleType,
		userSourcedId: user.sourcedId,
		orgSourcedId: 'pine-north',
		beginDate: '2026-10-15',
		endDate: '2027-06-01'
	});
	expect(baseline.roles.map(({ sourcedId }) => sourcedId)).not.toContain(newRole?.sourcedId);
	expect(preview.changes.find(({ sourcedId }) => sourcedId === sourceRole.sourcedId)).toEqual({
		file: 'roles',
		sourcedId: sourceRole.sourcedId,
		before: sourceRole,
		after: { ...sourceRole, endDate: '2026-10-15' }
	});
	expect(preview.changes.filter(({ file }) => file === 'enrollments')).toEqual([
		{
			file: 'enrollments',
			sourcedId: ending.sourcedId,
			before: ending,
			after: { ...ending, endDate: '2026-10-15' }
		}
	]);
	expect(preview.operations).toEqual([operation]);
	expect(listRosterRevisions(id)).toEqual([{ revision: 1 }]);

	const revision = saveRosterScenario(id, preview.token);
	const saved = getRosterSnapshot(id, revision);
	expect(saved?.scenario).toMatchObject({
		operations: [operation],
		sourceRevision: 1,
		effectiveDate
	});
	expect(getRosterSnapshot(id, 1)?.dataset).toEqual(baseline);
	const exportId = saveBulkExport(id, undefined, revision);
	const parsed = parseOneRoster12BulkZip(getExportZip(id, exportId)!.zip);
	expect(parsed.valid).toBe(true);
	if (!parsed.valid) throw new Error(JSON.stringify(parsed.errors));
	expect(parsed.dataset.users.filter(({ sourcedId }) => sourcedId === user.sourcedId)).toEqual([
		user
	]);
	expect(
		parsed.dataset.roles.filter(({ userSourcedId }) => userSourcedId === user.sourcedId)
	).toEqual([{ ...sourceRole, endDate: '2026-10-15' }, newRole]);
	expect(
		parsed.dataset.enrollments.filter(({ userSourcedId }) => userSourcedId === user.sourcedId)
	).toEqual([{ ...ending, endDate: '2026-10-15' }, continuing, historical]);
});

test('rejects incomplete, duplicate, and historical teaching assignment choices', () => {
	const { id, operation, historical } = createBaseline();
	const [end, keep] = operation.teachingAssignments;
	const invalidChoices = [
		[end],
		[end, end],
		[end, keep, { enrollmentId: historical.sourcedId, action: 'end' }]
	] satisfies StaffRoleChange['teachingAssignments'][];

	for (const teachingAssignments of invalidChoices) {
		expect(() =>
			previewRosterScenario(
				id,
				{ effectiveDate, operations: [{ ...operation, teachingAssignments }] },
				modifiedAt
			)
		).toThrow('Choose End or Continue once for each active teaching assignment.');
	}
	expect(listRosterRevisions(id)).toEqual([{ revision: 1 }]);
});
