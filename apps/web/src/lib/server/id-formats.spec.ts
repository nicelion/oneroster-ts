import { expect, it } from 'vitest';
import { defaultCalendar } from '#lib/district-profile.js';
import { readDistrictProfileForm } from './district-profile-form';
import { generateDistrictBaseline } from './district-roster';

it('applies student ID settings saved through the district form', () => {
	const data = new FormData();
	for (const [key, value] of Object.entries(defaultCalendar)) data.set('calendar.' + key, value);
	for (const [key, value] of Object.entries({
		name: 'Lake',
		seed: '42',
		school: '0',
		'school.0.name': 'South',
		'school.0.grade': '09',
		'school.0.studentsPerSchool': '1',
		'school.0.adminsPerSchool': '0',
		'school.0.teachersPerSchool': '0',
		'school.0.parentsPerStudent': '0',
		'format.student': 'sequence',
		'padding.student': '4',
		'start.student': '7'
	}))
		data.set(key, value);
	const { profile, error } = readDistrictProfileForm(data);
	if (!profile) throw Error(error);
	expect(generateDistrictBaseline(profile).users[0]?.sourcedId).toBe('0007');
});
