import { error, fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { blankSchool, defaultCalendar } from '#lib/district-profile.js';
import { readDistrictProfileForm, toFormValues } from '#lib/server/district-profile-form.js';
import {
	createDistrictProfile,
	getDistrictProfile,
	updateDistrictProfile
} from '#lib/server/district-profiles.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	if (params.id === 'new') {
		return {
			isNew: true,
			values: {
				name: '',
				seed: '42',
				sourcedId: '',
				schools: [blankSchool()],
				calendar: defaultCalendar,
				idPrefixes: {},
				emailTemplates: {}
			}
		};
	}

	const profile = getDistrictProfile(params.id);
	if (!profile) error(404, 'District profile not found.');
	return { isNew: false, values: toFormValues(profile) };
};

export const actions: Actions = {
	save: async ({ params, request }) => {
		const result = readDistrictProfileForm(await request.formData());
		if (!result.profile) return fail(400, { values: result.values, error: result.error });

		if (params.id === 'new') {
			createDistrictProfile(result.profile);
		} else if (!updateDistrictProfile(params.id, result.profile)) {
			error(404, 'District profile not found.');
		}

		redirect(303, resolve('/'));
	}
};
