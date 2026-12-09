import { error, fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { getDistrictProfile, updateDistrictProfile } from '#lib/server/district-profiles.js';
import { getBaselineCounts } from '#lib/server/roster-exports.js';
import type { Actions, PageServerLoad } from './$types';

function readSchool(id: string, schoolId: string) {
	const district = getDistrictProfile(id);
	if (!district) error(404, 'District profile not found.');
	const school = district.schools.find((school) => school.id === schoolId);
	if (!school) error(404, 'School profile not found.');
	return { district, school };
}

export const load: PageServerLoad = ({ params }) => {
	const { district, school } = readSchool(params.id, params.schoolId);
	return {
		districtId: params.id,
		districtName: district.name,
		schoolName: school.name,
		courseCount: school.counts.coursesPerSchool,
		courseTitles: school.courseTitles?.slice(0, school.counts.coursesPerSchool) ?? [],
		classCount: school.counts.classesPerSchool,
		hasBaseline: Boolean(getBaselineCounts(params.id))
	};
};

export const actions: Actions = {
	save: async ({ params, request }) => {
		const formData = await request.formData();
		const { district, school } = readSchool(params.id, params.schoolId);
		if (getBaselineCounts(params.id)) {
			return fail(409, { values: undefined, error: 'The baseline has already been generated.' });
		}

		const count = formData.get('courseCount');
		const courseCount = typeof count === 'string' && count !== '' ? Number(count) : undefined;
		const courseTitles = formData
			.getAll('title')
			.map((value) => (typeof value === 'string' ? value.trim() : ''));
		const values = { courseCount, courseTitles };

		if (courseCount === undefined || !Number.isSafeInteger(courseCount) || courseCount < 0) {
			return fail(400, { values, error: 'Enter a nonnegative whole number for courses.' });
		}
		if (courseTitles.length > courseCount) {
			return fail(400, { values, error: 'Enter at least as many courses as titles.' });
		}
		const emptyTitle = courseTitles.indexOf('');
		if (emptyTitle !== -1) {
			return fail(400, { values, error: `Enter a title for course ${emptyTitle + 1}.` });
		}

		school.counts.coursesPerSchool = courseCount;
		school.courseTitles = courseTitles.length ? courseTitles : undefined;
		if (!updateDistrictProfile(params.id, district)) error(404, 'District profile not found.');
		redirect(303, resolve('/districts/[id]', { id: params.id }));
	}
};
