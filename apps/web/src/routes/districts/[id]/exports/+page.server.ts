import { error, fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { isExportFile } from '#lib/export-selection.js';
import { getDistrictProfile } from '#lib/server/district-profiles.js';
import { generateDistrictBaseline, RosterInputError } from '#lib/server/district-roster.js';
import {
	getBaselineCounts,
	listExports,
	saveBaseline,
	saveBulkExport
} from '#lib/server/roster-exports.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const district = getDistrictProfile(params.id);
	if (!district) error(404, 'District profile not found.');
	return {
		id: params.id,
		districtName: district.name,
		counts: getBaselineCounts(params.id),
		exports: listExports(params.id)
	};
};

export const actions: Actions = {
	generate: ({ params }) => {
		const profile = getDistrictProfile(params.id);
		if (!profile) error(404, 'District profile not found.');
		if (!getBaselineCounts(params.id)) {
			try {
				saveBaseline(params.id, generateDistrictBaseline(profile));
			} catch (cause) {
				if (cause instanceof RosterInputError) return fail(400, { error: cause.message });
				throw cause;
			}
		}
		redirect(303, resolve('/districts/[id]/exports', params));
	},
	export: async ({ params, request }) => {
		if (!getDistrictProfile(params.id)) error(404, 'District profile not found.');
		const files = (await request.formData()).getAll('file');
		if (!files.every(isExportFile))
			return fail(400, { error: 'Choose from the available roster files.' });
		let exportId: string;
		try {
			exportId = saveBulkExport(params.id, files);
		} catch (cause) {
			if (cause instanceof RosterInputError) return fail(400, { error: cause.message });
			throw cause;
		}
		redirect(303, resolve('/districts/[id]/exports/[exportId]', { id: params.id, exportId }));
	}
};
