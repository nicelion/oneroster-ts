import {
	createOneRosterZip,
	generateOneRosterDataset,
	parseOneRosterZip,
	validateOneRosterDataset
} from '@nicelion/oneroster-ts';
import { expect, test } from 'vitest';

test('round-trips a synthetic roster through the workspace package', async () => {
	const dataset = generateOneRosterDataset({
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

	expect(validateOneRosterDataset(dataset).errors).toEqual([]);
	const result = await parseOneRosterZip(createOneRosterZip(dataset).toBuffer());
	expect(result.valid).toBe(true);
	expect(result.dataset?.orgs).toEqual(dataset.orgs);
});
