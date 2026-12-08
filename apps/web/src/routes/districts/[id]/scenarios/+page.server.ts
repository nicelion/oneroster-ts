import { error, fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { RosterOperation } from '#lib/roster-scenario.js';
import { gradeStudents } from '#lib/server/apply-grade-progression.js';
import { rosterRecordChanges } from '#lib/server/apply-roster-scenario.js';
import { departureOperation, readDepartureFields } from '#lib/server/departure-form.js';
import { getDistrictProfile } from '#lib/server/district-profiles.js';
import { RosterInputError } from '#lib/server/district-roster.js';
import { saveBulkExport } from '#lib/server/roster-exports.js';
import { previewRosterScenario, saveRosterScenario } from '#lib/server/roster-scenarios.js';
import { getRosterSnapshot, listRosterRevisions } from '#lib/server/roster-snapshots.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	const district = getDistrictProfile(params.id);
	if (!district) error(404, 'District profile not found.');

	const revisions = listRosterRevisions(params.id);
	const latest = revisions[0];
	const requested = url.searchParams.get('revision');
	const selected =
		requested === null ? latest : revisions.find(({ revision }) => String(revision) === requested);
	if (requested !== null && !selected) error(404, 'Roster revision not found.');

	const snapshot = selected && getRosterSnapshot(params.id, selected.revision);
	const source =
		snapshot?.scenario && getRosterSnapshot(params.id, snapshot.scenario.sourceRevision);
	return {
		id: params.id,
		districtName: district.name,
		revisions,
		latest,
		selected,
		gradeStudents: snapshot ? gradeStudents(snapshot.dataset) : [],
		departureScopes: {
			orgs:
				snapshot?.dataset.orgs.map(({ sourcedId, type, name }) => ({ sourcedId, type, name })) ??
				[],
			grades: [
				...new Set([
					...(snapshot?.dataset.users.flatMap(({ grades }) => grades) ?? []),
					...(snapshot?.dataset.courses.flatMap(({ grades }) => grades) ?? [])
				])
			].sort()
		},
		savedChanges: source && snapshot ? rosterRecordChanges(source.dataset, snapshot.dataset) : [],
		users:
			snapshot?.dataset.users.map(({ sourcedId, givenName, familyName, enabledUser }) => ({
				sourcedId,
				givenName,
				familyName,
				enabledUser
			})) ?? []
	};
};

export const actions: Actions = {
	preview: async ({ params, request }) => {
		if (!getDistrictProfile(params.id)) error(404, 'District profile not found.');
		const fields = await request.formData();
		const read = (name: string) => {
			const value = fields.get(name);
			return typeof value === 'string' ? value : '';
		};
		const readGradeSelections = (name: string) => ({
			selected: read(name) === 'on',
			userIds: [
				...new Set(fields.getAll(`${name}.userId`).filter((value) => typeof value === 'string'))
			]
		});
		const values = {
			effectiveDate: read('effectiveDate'),
			access: fields.get('access') === 'on',
			userId: read('access.userId'),
			enabledUser: read('access.enabledUser'),
			studentDeparture: readDepartureFields(read, 'student'),
			staffDeparture: readDepartureFields(read, 'staff'),
			advanceGrade: readGradeSelections('advanceGrade'),
			graduation: readGradeSelections('graduation')
		};

		try {
			const operations: RosterOperation[] = [];
			if (values.access) {
				const { userId, enabledUser } = values;
				if (enabledUser !== 'true' && enabledUser !== 'false') {
					throw new RosterInputError('Choose whether to enable or disable access.');
				}
				operations.push({ kind: 'access', userId, enabledUser });
			}
			if (values.studentDeparture.selected) {
				operations.push(departureOperation('student', values.studentDeparture));
			}
			if (values.staffDeparture.selected) {
				operations.push(departureOperation('staff', values.staffDeparture));
			}
			if (values.advanceGrade.selected) {
				operations.push({ kind: 'advance-grade', userIds: values.advanceGrade.userIds });
			}
			if (values.graduation.selected) {
				operations.push({ kind: 'graduation', userIds: values.graduation.userIds });
			}
			const preview = previewRosterScenario(
				params.id,
				{ effectiveDate: values.effectiveDate, operations },
				new Date().toISOString()
			);
			return { values, preview };
		} catch (cause) {
			if (cause instanceof RosterInputError) return fail(400, { values, error: cause.message });
			throw cause;
		}
	},
	save: async ({ params, request }) => {
		if (!getDistrictProfile(params.id)) error(404, 'District profile not found.');
		const token = (await request.formData()).get('token');
		let revision: number;
		try {
			revision = saveRosterScenario(params.id, typeof token === 'string' ? token : '');
		} catch (cause) {
			if (cause instanceof RosterInputError) return fail(409, { error: cause.message });
			throw cause;
		}
		redirect(303, resolve(`/districts/[id]/scenarios?revision=${revision}`, params));
	},
	export: async ({ params, request }) => {
		if (!getDistrictProfile(params.id)) error(404, 'District profile not found.');
		const revision = Number((await request.formData()).get('revision'));
		if (!Number.isSafeInteger(revision) || revision < 1) {
			return fail(400, { error: 'Choose a saved roster revision to export.' });
		}

		let exportId: string;
		try {
			exportId = saveBulkExport(params.id, undefined, revision);
		} catch (cause) {
			if (cause instanceof RosterInputError) return fail(400, { error: cause.message });
			throw cause;
		}
		redirect(303, resolve('/districts/[id]/exports/[exportId]', { id: params.id, exportId }));
	}
};
