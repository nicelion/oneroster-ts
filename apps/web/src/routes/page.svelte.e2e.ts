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
