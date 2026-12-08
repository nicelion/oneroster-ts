import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const studentTemplate =
	'{firstName}.{lastName}@{schoolAbbreviation}.{districtAbbreviation}.example.test';

test('creates, reopens, and updates a district profile', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { name: 'No districts yet' })).toBeVisible();
	await page.getByRole('link', { name: 'New district' }).click();
	await page.getByLabel('District name').fill('Pine Valley School District');
	await page.getByLabel('District abbreviation').fill('pv');
	await page.getByLabel('School name').fill('Pine Valley Elementary');
	await page.getByLabel('School abbreviation').fill('elementary');
	await page.getByLabel('Students', { exact: true }).fill('125');
	await page.getByRole('button', { name: 'Add school' }).click();
	await page.getByLabel('School name').nth(1).fill('Pine Valley Middle');
	await page.getByLabel('Students', { exact: true }).nth(1).fill('235');
	const secondSchool = page.getByRole('group', { name: 'School 2', exact: true });
	const secondSchoolOverride = secondSchool.getByLabel('School sourcedId override');
	await secondSchoolOverride.fill('pv-middle');
	await page.getByText('Advanced settings', { exact: true }).click();
	await page.getByLabel('Seed').fill('314');
	await page.getByLabel('District sourcedId').fill('pv-district');
	await page.getByLabel('Student prefix').fill('pv-student');
	for (const variable of ['firstName', 'lastName', 'districtAbbreviation', 'schoolAbbreviation']) {
		await expect(page.getByText(`{${variable}}`, { exact: true })).toBeVisible();
	}
	await page.getByLabel('Student email template').fill(studentTemplate);
	const studentPreview = page.getByLabel('Student email preview');
	await expect(studentPreview).toContainText('alex.rivera@elementary.pv.example.test');
	await page.getByLabel('Preview school').selectOption({ label: 'Pine Valley Middle' });
	await expect(studentPreview).toContainText('Enter values for {schoolAbbreviation}.');
	await secondSchool.getByLabel('School abbreviation').fill('middle');
	await expect(studentPreview).toContainText('alex.rivera@middle.pv.example.test');
	await page.getByRole('button', { name: 'Save district' }).click();

	const district = page.getByRole('link', { name: 'Pine Valley School District 2 schools' });
	await expect(district).toBeVisible();
	const districtUrl = await district.getAttribute('href');
	await district.click();
	await expect(page.getByRole('heading', { name: 'Edit district' })).toBeVisible();
	await page.reload();
	await expect(page.getByLabel('District name')).toHaveValue('Pine Valley School District');
	await expect(page.getByLabel('District abbreviation')).toHaveValue('pv');
	await expect(page.getByLabel('School name').nth(1)).toHaveValue('Pine Valley Middle');
	await expect(secondSchool.getByLabel('School abbreviation')).toHaveValue('middle');
	await expect(page.getByLabel('Students', { exact: true }).nth(1)).toHaveValue('235');
	await expect(secondSchoolOverride).toHaveValue('pv-middle');
	await page.getByText('Advanced settings', { exact: true }).click();
	await expect(page.getByLabel('Seed')).toHaveValue('314');
	await expect(page.getByLabel('District sourcedId')).toHaveValue('pv-district');
	await expect(page.getByLabel('Student prefix')).toHaveValue('pv-student');
	await expect(page.getByLabel('Student email template')).toHaveValue(studentTemplate);

	await page.getByLabel('School name').first().fill('Pine Valley Middle');
	await page.getByRole('button', { name: 'Save district' }).click();
	await expect(page.getByRole('alert')).toHaveText('Enter a unique name for Pine Valley Middle.');
	await page.getByRole('button', { name: 'Remove school 1' }).click();
	await page.getByLabel('District name').fill('Pine Valley Unified');
	await page.getByRole('button', { name: 'Save district' }).click();
	const renamedDistrict = page.getByRole('link', { name: 'Pine Valley Unified 1 school' });
	await expect(renamedDistrict).toHaveAttribute('href', districtUrl!);
	await renamedDistrict.click();
	await expect(page.getByLabel('School name')).toHaveValue('Pine Valley Middle');
	await expect(page.getByLabel('School abbreviation')).toHaveValue('middle');
	await expect(page.getByLabel('Students', { exact: true })).toHaveValue('235');
	await expect(page.getByLabel('School sourcedId override')).toHaveValue('pv-middle');
});

test('downloads a two-school baseline and previews, saves, and exports exact student arrivals', async ({
	page,
	request
}) => {
	await page.goto('/districts/new');
	await page.getByLabel('District name').fill('Maple Ridge Schools');
	await page.getByLabel('District abbreviation').fill('maple');
	await page.getByLabel('School name').fill('Maple Elementary');
	await page.getByLabel('School abbreviation').fill('elementary');
	await page.getByRole('button', { name: 'Add school' }).click();
	await page.getByLabel('School name').nth(1).fill('Maple Middle');
	await page.getByLabel('School abbreviation').nth(1).fill('middle');
	await page.getByLabel('School sourcedId override').nth(1).fill('maple-middle');
	await page.getByLabel('Term name').fill('Autumn 2026');
	await page.getByLabel('Term start').fill('2026-09-01');
	await page.getByText('Advanced settings', { exact: true }).click();
	await page.getByLabel('Student email template').fill(studentTemplate);
	await page.getByRole('button', { name: 'Save district' }).click();
	await page.getByRole('link', { name: 'Maple Ridge Schools 2 schools' }).click();
	await page.getByRole('link', { name: 'Roster exports' }).click();
	await page.getByRole('button', { name: 'Generate baseline' }).click();
	await expect(page.getByRole('button', { name: 'Create complete Bulk export' })).toBeVisible();

	await page.getByText('Custom file-selection test', { exact: true }).click();
	await page.getByRole('button', { name: 'Clear all' }).click();
	await page.getByRole('checkbox', { name: /enrollments.csv/ }).check();
	await expect(page.getByRole('checkbox', { name: /^courses.csv/ })).toBeChecked();
	await expect(page.getByRole('checkbox', { name: /^courses.csv/ })).toBeDisabled();
	await page.getByRole('button', { name: 'Clear all' }).click();
	await page.getByRole('checkbox', { name: /^orgs.csv/ }).check();
	await page.getByRole('button', { name: 'Create complete Bulk export' }).click();
	const files = page.getByRole('navigation', { name: 'Export files' });
	await expect(files.getByRole('link')).toHaveCount(8);
	await expect(page.getByRole('cell', { name: 'file.userResources' })).toBeVisible();

	const firstUrl = page.url();
	const download = page.getByRole('link', { name: 'Download ZIP' });
	const downloadUrl = (await download.getAttribute('href'))!;
	const originalZip = await request.get(downloadUrl);
	expect(originalZip.headers()['content-type']).toBe('application/zip');
	const originalBytes = await originalZip.body();
	const { parseOneRoster12BulkZip } = await import('@nicelion/oneroster-ts');
	const parsed = parseOneRoster12BulkZip(originalBytes);
	expect(parsed.valid).toBe(true);
	if (!parsed.valid) return;
	expect(parsed.dataset.orgs.map((org) => org.name)).toEqual([
		'Maple Ridge Schools',
		'Maple Elementary',
		'Maple Middle'
	]);
	expect(parsed.dataset.academicSessions[1]).toMatchObject({
		title: 'Autumn 2026',
		startDate: '2026-09-01'
	});
	expect(
		parsed.dataset.users.find(
			(user) => user.role === 'student' && user.orgSourcedIds[0] === 'maple-middle'
		)?.email
	).toMatch(/@middle\.maple\.example\.test$/);

	await files.getByRole('link', { name: /^users.csv/ }).click();
	await expect(page.getByRole('table').getByRole('row')).toHaveCount(101);
	await expect(page.getByRole('columnheader', { name: 'primaryOrgSourcedId' })).toBeVisible();
	await page.getByRole('link', { name: 'Next' }).click();
	await expect(page.getByText(/Rows 101–200 of/)).toBeVisible();
	await expect(
		page.getByRole('table').getByRole('row').nth(1).getByRole('cell').first()
	).toHaveText(parsed.dataset.users[100].sourcedId);
	await page.getByRole('searchbox', { name: 'Search rows' }).fill('maple-middle');
	await page.getByRole('button', { name: 'Search', exact: true }).click();
	await expect(page.getByText(/Rows 1–100 of 312/)).toBeVisible();

	await page.getByRole('link', { name: 'Roster exports' }).click();
	await page.getByRole('link', { name: 'District settings' }).click();
	await page.getByLabel('School name').first().fill('Renamed Elementary');
	await page.getByLabel('Students', { exact: true }).first().fill('1');
	await page.getByRole('button', { name: 'Save district' }).click();
	await page.getByRole('link', { name: 'Maple Ridge Schools 2 schools' }).click();
	await page.getByRole('link', { name: 'Roster exports' }).click();

	await page.getByText('Custom file-selection test', { exact: true }).click();
	await page.getByRole('button', { name: 'Clear all' }).click();
	await page.getByRole('checkbox', { name: /^orgs.csv/ }).check();
	await page.getByRole('button', { name: 'Create custom export' }).click();
	await expect(files.getByRole('link')).toHaveCount(2);
	await expect(page.getByRole('row', { name: 'file.users absent' })).toBeVisible();
	await files.getByRole('link', { name: /^orgs.csv/ }).click();
	await expect(page.getByRole('cell', { name: 'Maple Elementary' })).toBeVisible();
	await expect(page.getByRole('cell', { name: 'Renamed Elementary' })).toHaveCount(0);
	await page.getByRole('link', { name: 'Roster exports' }).click();
	await expect(page.getByRole('heading', { name: 'Export history' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Download ZIP' })).toHaveCount(2);
	await page.goto(firstUrl);
	expect(await (await request.get(downloadUrl)).body()).toEqual(originalBytes);

	await page.getByRole('link', { name: 'Roster exports' }).click();
	await page.getByRole('link', { name: 'District settings' }).click();
	await page.getByRole('link', { name: 'Roster changes' }).click();
	await page.getByLabel('Effective date').fill('2026-10-01');
	await page.getByRole('checkbox', { name: 'Student arrivals' }).check();
	await page.getByLabel('Student arrival school').selectOption('maple-middle');
	await page.getByLabel('Arrival grade').selectOption('10');
	await page.getByLabel('Student arrival count').fill('2');
	const firstClass = parsed.dataset.classes.find(
		({ schoolSourcedId }) => schoolSourcedId === 'maple-middle'
	)!;
	await page
		.getByRole('group', { name: 'Initial class enrollments' })
		.getByRole('checkbox', { name: new RegExp(firstClass.classCode) })
		.check();
	await page.getByRole('button', { name: 'Preview changes' }).click();

	const preview = page.getByRole('region', { name: 'Scenario preview' });
	await expect(preview.getByText('Effective 2026-10-01 · From revision 1')).toBeVisible();
	await expect(preview.getByText('beginDate', { exact: true })).toHaveCount(4);
	await page.getByRole('button', { name: 'Save roster scenario' }).click();
	await expect(page.getByRole('heading', { name: 'Roster revision 2' })).toBeVisible();
	await page.getByRole('button', { name: 'Create complete Bulk export' }).click();

	const startedDownload = page.waitForEvent('download');
	await page.getByRole('link', { name: 'Download ZIP' }).click();
	const scenarioZip = await startedDownload;
	const downloaded = parseOneRoster12BulkZip(await readFile(await scenarioZip.path()));
	expect(downloaded.valid).toBe(true);
	if (!downloaded.valid) return;
	const arrivals = downloaded.dataset.users.slice(parsed.dataset.users.length);
	expect(arrivals).toMatchObject([
		{ grades: ['10'], orgSourcedIds: ['maple-middle'] },
		{ grades: ['10'], orgSourcedIds: ['maple-middle'] }
	]);
	expect(downloaded.dataset.enrollments.slice(parsed.dataset.enrollments.length)).toMatchObject(
		arrivals.map(({ sourcedId }) => ({
			userSourcedId: sourcedId,
			classSourcedId: firstClass.sourcedId,
			beginDate: '2026-10-01'
		}))
	);
});
