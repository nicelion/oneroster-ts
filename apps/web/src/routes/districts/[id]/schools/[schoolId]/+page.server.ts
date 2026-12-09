import { error, fail, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { parseCourseSubjects, type CourseDetails } from '#lib/district-profile.js';
import { listCatalogCourses, predefinedCourses } from '#lib/server/course-catalog.js';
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
	const hasBaseline = Boolean(getBaselineCounts(params.id));
	return {
		districtId: params.id,
		districtName: district.name,
		schoolName: school.name,
		courseDetails: Array.from({ length: school.counts.coursesPerSchool }, (_, index) => {
			const course = school.courseDetails?.[index];
			return {
				title: course?.title ?? '',
				subjects: course?.subjects?.join(', ') ?? '',
				sections: String(course?.sections ?? '')
			};
		}),
		defaultClassCount: school.counts.classesPerSchool,
		hasBaseline,
		catalogCourses: hasBaseline ? [] : listCatalogCourses(),
		predefinedCourses: hasBaseline ? [] : predefinedCourses
	};
};

export const actions: Actions = {
	save: async ({ params, request }) => {
		const formData = await request.formData();
		const { district, school } = readSchool(params.id, params.schoolId);
		if (getBaselineCounts(params.id)) {
			return fail(409, { values: undefined, error: 'The baseline has already been generated.' });
		}

		const text = (value: FormDataEntryValue | undefined) =>
			typeof value === 'string' ? value.trim() : '';
		const subjects = formData.getAll('subjects');
		const sections = formData.getAll('sections');
		const courseDetails = formData.getAll('title').map((title, index) => ({
			title: text(title),
			subjects: text(subjects[index]),
			sections: text(sections[index])
		}));
		const values = { courseDetails };
		const courses: CourseDetails[] = [];
		for (const [index, { title, subjects, sections }] of courseDetails.entries()) {
			const count = sections === '' ? undefined : Number(sections);
			if (count !== undefined && (!/^\d+$/.test(sections) || !Number.isSafeInteger(count))) {
				return fail(400, {
					values,
					error: `Enter a nonnegative whole number of classes for course ${index + 1}.`
				});
			}
			const subjectNames = parseCourseSubjects(subjects);
			courses.push({
				title,
				subjects: subjectNames.length ? subjectNames : undefined,
				sections: count
			});
		}

		school.counts.coursesPerSchool = courses.length;
		school.courseDetails = courses;
		if (!updateDistrictProfile(params.id, district)) error(404, 'District profile not found.');
		redirect(303, resolve('/districts/[id]', { id: params.id }));
	}
};
