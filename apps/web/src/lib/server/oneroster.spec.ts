import { generateOneRosterFileSet } from '@nicelion/oneroster-generator';
import { createOneRoster } from '@nicelion/oneroster-ts';
import { expect, test } from 'vitest';

test('round-trips a synthetic roster through the workspace package', () => {
	const dataset = generateOneRosterFileSet({
		seed: 11,
		counts: {
			districts: 1,
			schoolsPerDistrict: 2,
			studentsPerSchool: 1,
			teachersPerSchool: 1,
			adminsPerSchool: 0,
			parentsPerStudent: 0,
			coursesPerSchool: 1,
			classesPerSchool: 1
		}
	});

	const binding = createOneRoster({ version: '1.2' });
	const archive = binding.write(dataset, 'zip');
	if (!archive.valid) throw new Error(JSON.stringify(archive.diagnostics));
	const result = binding.parse(archive.data);
	if (!result.valid) throw new Error(JSON.stringify(result.diagnostics));
	expect(result.data.files).toEqual(dataset.files);
});
