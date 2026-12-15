import { readFileSync } from 'node:fs';
import { generateFileSet, resolveConfig } from '@nicelion/oneroster-generator';
import { test, expect } from 'vitest';
import { bulkFiles } from '#lib/roster.js';
import { binding, districtConfig, generateDistrictBaseline } from './district-roster';

test('publishes the two-school example with the same settings and parsed records as the API', () => {
	const example = JSON.parse(
		readFileSync('../../packages/oneroster-generator/examples/two-schools.json', 'utf8')
	);
	const counts = {
		studentsPerSchool: 1,
		teachersPerSchool: 1,
		adminsPerSchool: 0,
		parentsPerStudent: 0,
		coursesPerSchool: 1,
		classesPerSchool: 2
	};
	const profile = {
		seed: 401,
		name: 'Cedar Schools',
		sourcedId: '001',
		schools: [
			{ name: 'Cedar North', sourcedId: '002', counts },
			{ name: 'Cedar South', sourcedId: '003', counts: { ...counts, studentsPerSchool: 2 } }
		],
		calendar: {
			title: '2025-2026',
			startDate: '2025-08-01',
			endDate: '2026-06-30',
			termTitle: 'Fall Term',
			termStartDate: '2025-08-01',
			termEndDate: '2025-12-20'
		},
		emailTemplates: { student: '{role}.{sourcedId}@{domain}' },
		idPrefixes: {}
	};
	const preview = resolveConfig(districtConfig(profile));
	if (!preview.valid) throw Error(JSON.stringify(preview.diagnostics));
	expect(preview.data.schools.map((school) => school.counts.students)).toEqual([1, 2]);
	const generated = generateFileSet(example);
	if (!generated.valid) throw Error(JSON.stringify(generated.diagnostics));
	const csv = binding.write(generated.data);
	const zip = binding.write(bulkFiles(generateDistrictBaseline(profile)), 'zip');
	if (!csv.valid || !zip.valid) throw Error(JSON.stringify([csv.diagnostics, zip.diagnostics]));
	expect(binding.parse(zip.data)).toEqual(binding.parse(csv.data));
});
