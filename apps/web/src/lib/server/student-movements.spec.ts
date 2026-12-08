import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseOneRoster12BulkZip } from '@nicelion/oneroster-ts';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { defaultCalendar, type DistrictProfile } from '#lib/district-profile.js';
import { createDistrictProfile, listDistrictProfiles } from './district-profiles';
import { generateDistrictBaseline } from './district-roster';
import { getExportZip, saveBaseline, saveBulkExport } from './roster-exports';
import { previewRosterScenario, saveRosterScenario } from './roster-scenarios';
import { getRosterSnapshot, listRosterRevisions } from './roster-snapshots';

let directory: string;
const sourceSchoolId = 'cedar-north';
const destinationSchoolId = 'cedar-south';
const effectiveDate = '2026-10-01';
const modifiedAt = '2026-12-01T12:00:00.000Z';

beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), 'oneroster-student-movements-'));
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
		classesPerSchool: 4
	};
	const profile: DistrictProfile = {
		name: 'Cedar Schools',
		sourcedId: 'cedar',
		seed: 401,
		schools: [
			{ name: 'Cedar North', sourcedId: sourceSchoolId, counts },
			{ name: 'Cedar South', sourcedId: destinationSchoolId, counts }
		],
		calendar: defaultCalendar,
		idPrefixes: {},
		emailTemplates: {}
	};
	createDistrictProfile(profile);
	const [{ id }] = listDistrictProfiles();
	const baseline = generateDistrictBaseline(profile);
	const student = baseline.users.find(
		(user) => user.role === 'student' && user.orgSourcedIds[0] === sourceSchoolId
	)!;
	const [sourceClass, openSection, anotherClass, priorClass] = baseline.classes.filter(
		({ schoolSourcedId }) => schoolSourcedId === sourceSchoolId
	);
	const sourceEnrollment = baseline.enrollments.find(
		(row) => row.userSourcedId === student.sourcedId && row.classSourcedId === sourceClass.sourcedId
	)!;
	baseline.enrollments = baseline.enrollments.filter(
		(row) => row.userSourcedId !== student.sourcedId || row.classSourcedId !== openSection.sourcedId
	);
	const [termId] = priorClass.termSourcedIds;
	const term = baseline.academicSessions.find(({ sourcedId }) => sourcedId === termId)!;
	const priorTerm = {
		...term,
		sourcedId: `${termId}-prior` as typeof termId,
		title: 'Prior term',
		startDate: '2026-08-01',
		endDate: '2026-09-30'
	};
	baseline.academicSessions.push(priorTerm);
	priorClass.termSourcedIds = [priorTerm.sourcedId];
	saveBaseline(id, baseline);
	return { id, baseline, student, sourceEnrollment, openSection, anotherClass };
}

function exportRevision(id: string, revision: number) {
	const exportId = saveBulkExport(id, undefined, revision);
	const zip = getExportZip(id, exportId)!.zip;
	const parsed = parseOneRoster12BulkZip(zip);
	if (!parsed.valid) throw new Error(JSON.stringify(parsed.errors));
	return parsed;
}

test('ends one class enrollment and starts an open section without changing the student or membership', () => {
	const { id, baseline, student, sourceEnrollment, openSection, anotherClass } = createBaseline();
	const operations = [
		{
			kind: 'class-enrollment-change',
			userId: student.sourcedId,
			sourceEnrollmentId: sourceEnrollment.sourcedId,
			destinationClassId: openSection.sourcedId
		}
	] as const;
	const preview = previewRosterScenario(id, { effectiveDate, operations }, modifiedAt);
	const unaffected = baseline.enrollments.find(
		(row) =>
			row.userSourcedId === student.sourcedId && row.classSourcedId === anotherClass.sourcedId
	)!;
	expect(preview.changes).toEqual([
		{
			file: 'enrollments',
			sourcedId: sourceEnrollment.sourcedId,
			before: sourceEnrollment,
			after: { ...sourceEnrollment, endDate: '2026-10-01' }
		},
		expect.objectContaining({
			file: 'enrollments',
			after: expect.objectContaining({
				beginDate: '2026-10-01',
				endDate: '2026-12-21',
				role: 'student',
				classSourcedId: openSection.sourcedId,
				schoolSourcedId: sourceSchoolId,
				userSourcedId: student.sourcedId
			})
		})
	]);

	const saved = saveRosterScenario(id, preview.token);
	expect(listRosterRevisions(id).map(({ revision }) => revision)).toEqual([2, 1]);
	expect(getRosterSnapshot(id, 1)?.dataset.enrollments).toEqual(baseline.enrollments);

	const { dataset } = exportRevision(id, saved);
	expect(dataset.users.find(({ sourcedId }) => sourcedId === student.sourcedId)).toEqual(student);
	expect(dataset.roles).toEqual(baseline.roles);
	expect(dataset.enrollments).toEqual(
		expect.arrayContaining([unaffected, ...preview.changes.map(({ after }) => after)])
	);
	expect(dataset.enrollments).toHaveLength(baseline.enrollments.length + 1);
	expect(baseline.enrollments.map(({ sourcedId }) => sourcedId)).not.toContain(
		preview.changes[1].sourcedId
	);
});

test('exports a transfer with one student, the new primary school, and historical associations', () => {
	const { id, baseline, student } = createBaseline();
	const [destinationClassId, otherDestinationId] = baseline.classes
		.filter(({ schoolSourcedId }) => schoolSourcedId === destinationSchoolId)
		.map(({ sourcedId }) => sourcedId);
	const beforeRole = baseline.roles.find(
		({ userSourcedId }) => userSourcedId === student.sourcedId
	)!;
	const beforeEnrollments = baseline.enrollments.filter(
		({ userSourcedId }) => userSourcedId === student.sourcedId
	);
	const operations = [
		{
			kind: 'school-transfer',
			userId: student.sourcedId,
			sourceSchoolId,
			destinationSchoolId,
			destinationClassIds: [destinationClassId, otherDestinationId]
		}
	] as const;
	const preview = previewRosterScenario(id, { effectiveDate, operations }, modifiedAt);
	expect(preview.changes.map(({ file }) => file)).toEqual([
		'users',
		'roles',
		'roles',
		'enrollments',
		'enrollments',
		'enrollments',
		'enrollments'
	]);
	expect(preview.changes).toContainEqual({
		file: 'roles',
		sourcedId: beforeRole.sourcedId,
		before: beforeRole,
		after: { ...beforeRole, endDate: '2026-10-01' }
	});

	const saved = saveRosterScenario(id, preview.token);
	const { dataset, files } = exportRevision(id, saved);
	expect(dataset.users.filter(({ sourcedId }) => sourcedId === student.sourcedId)).toEqual([
		expect.objectContaining({ username: student.username, enabledUser: student.enabledUser })
	]);
	expect(files.find(({ name }) => name === 'users.csv')?.rows).toContainEqual(
		expect.objectContaining({
			sourcedId: student.sourcedId,
			primaryOrgSourcedId: destinationSchoolId
		})
	);
	expect(dataset.roles.filter(({ userSourcedId }) => userSourcedId === student.sourcedId)).toEqual([
		{ ...beforeRole, endDate: '2026-10-01' },
		expect.objectContaining({
			userSourcedId: student.sourcedId,
			orgSourcedId: destinationSchoolId,
			role: 'student',
			beginDate: '2026-10-01',
			endDate: ''
		})
	]);
	const [firstEnrollment, secondEnrollment, priorEnrollment] = beforeEnrollments;
	expect(
		dataset.enrollments.filter(({ userSourcedId }) => userSourcedId === student.sourcedId)
	).toEqual([
		{ ...firstEnrollment, endDate: '2026-10-01' },
		{ ...secondEnrollment, endDate: '2026-10-01' },
		priorEnrollment,
		...operations[0].destinationClassIds.map((classSourcedId) =>
			expect.objectContaining({
				classSourcedId,
				schoolSourcedId: destinationSchoolId,
				role: 'student',
				beginDate: '2026-10-01',
				endDate: '2026-12-21'
			})
		)
	]);
	expect(dataset.enrollments).toEqual(
		expect.arrayContaining(
			preview.changes.filter(({ file }) => file === 'enrollments').map(({ after }) => after)
		)
	);
	expect(getRosterSnapshot(id, 1)?.dataset).toEqual(baseline);
});

test('uses inclusive term starts and exclusive term ends when a baseline enrollment has blank dates', () => {
	const { id, baseline, student, sourceEnrollment, openSection } = createBaseline();
	const operations = [
		{
			kind: 'class-enrollment-change',
			userId: student.sourcedId,
			sourceEnrollmentId: sourceEnrollment.sourcedId,
			destinationClassId: openSection.sourcedId
		}
	] as const;

	expect(() =>
		previewRosterScenario(id, { effectiveDate: '2026-07-31', operations }, modifiedAt)
	).toThrow('Choose an active Class enrollment');
	expect(() =>
		previewRosterScenario(id, { effectiveDate: '2026-12-21', operations }, modifiedAt)
	).toThrow('Choose an active Class enrollment');
	const preview = previewRosterScenario(
		id,
		{ effectiveDate: '2026-08-01', operations },
		modifiedAt
	);
	expect(preview.changes.map(({ after }) => after)).toEqual([
		{ ...sourceEnrollment, endDate: '2026-08-01' },
		expect.objectContaining({ beginDate: '2026-08-01', endDate: '2026-12-21' })
	]);
	const saved = saveRosterScenario(id, preview.token);
	expect(exportRevision(id, saved).dataset.enrollments).toHaveLength(
		baseline.enrollments.length + 1
	);
});

test('rejects a class from the wrong school and a destination at its exclusive term end', () => {
	const { id, baseline, student, openSection } = createBaseline();
	const operations = [
		{
			kind: 'school-transfer',
			userId: student.sourcedId,
			sourceSchoolId,
			destinationSchoolId,
			destinationClassIds: [openSection.sourcedId]
		}
	] as const;
	expect(() => previewRosterScenario(id, { effectiveDate, operations }, modifiedAt)).toThrow(
		'Choose a destination class at the selected school'
	);
	const section = baseline.classes.find(
		({ schoolSourcedId }) => schoolSourcedId === destinationSchoolId
	)!;
	expect(() =>
		previewRosterScenario(
			id,
			{
				effectiveDate: '2026-12-21',
				operations: [{ ...operations[0], destinationClassIds: [section.sourcedId] }]
			},
			modifiedAt
		)
	).toThrow('has no term on the Effective date');
	expect(listRosterRevisions(id).map(({ revision }) => revision)).toEqual([1]);
});
