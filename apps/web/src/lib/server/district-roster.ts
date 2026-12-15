import { generateFileSet, type DistrictConfig } from '@nicelion/oneroster-generator';
import { createOneRoster, type Diagnostic } from '@nicelion/oneroster-ts';
import { bulkFiles, rosterRows, type Roster } from '#lib/roster.js';
import { defaultSchoolGrades, type DistrictProfile, emailRoleKeys } from '#lib/district-profile.js';
import { renderEmailTemplate } from '#lib/email-template.js';

export class RosterInputError extends Error {}

export const binding = createOneRoster({ version: '1.2' });

export function validateRoster(dataset: Roster) {
	const result = binding.validate(bulkFiles(dataset));
	if (!result.valid) throw new RosterInputError(validationMessage(result.diagnostics));
}

export function validationMessage(errors: Diagnostic[]): string {
	const first = errors.find((d) => d.severity === 'error')!;
	return [first.file, first.record && `row ${first.record}`, first.field, first.message]
		.filter(Boolean)
		.join(' · ');
}

export function districtConfig(profile: DistrictProfile): DistrictConfig {
	return {
		seed: profile.seed,
		district: {
			name: profile.name,
			sourcedId: profile.sourcedId || undefined,
			abbreviation: profile.abbreviation || undefined
		},
		schools: profile.schools.map(
			({ name, sourcedId, abbreviation, counts, grades, courseDetails }) => {
				const customTitles = courseDetails?.some(
					({ title }, index) => title && index < counts.coursesPerSchool
				);
				return {
					name,
					sourcedId: sourcedId || undefined,
					abbreviation: abbreviation || undefined,
					grades: grades ?? [...defaultSchoolGrades],
					counts: {
						students: counts.studentsPerSchool,
						teachers: counts.teachersPerSchool,
						admins: counts.adminsPerSchool,
						parentsPerStudent: counts.parentsPerStudent,
						courses: counts.coursesPerSchool,
						classes: counts.classesPerSchool
					},
					courses:
						courseDetails &&
						Array.from({ length: counts.coursesPerSchool }, (_, index) => ({
							...courseDetails[index],
							title: customTitles ? courseDetails[index]?.title || `Course ${index + 1}` : undefined
						}))
				};
			}
		),
		calendar: { ...profile.calendar, year: profile.calendar.endDate.slice(0, 4) },
		idFormats: profile.idFormats,
		idPrefixes: profile.idPrefixes
	};
}

export function generateDistrictBaseline(profile: DistrictProfile): Roster {
	for (const { name, counts, courseDetails } of profile.schools) {
		if (
			courseDetails === undefined &&
			counts.classesPerSchool > 0 &&
			counts.coursesPerSchool === 0
		) {
			throw new RosterInputError(`Add at least one course to generate classes at ${name}.`);
		}
	}
	const generated = generateFileSet(districtConfig(profile));
	if (!generated.valid) {
		throw new RosterInputError(
			generated.diagnostics.map((d) => [d.path, d.message].filter(Boolean).join(' · ')).join(' ')
		);
	}
	const dataset = rosterRows(generated.data);

	const schoolsByName = new Map(profile.schools.map((school) => [school.name, school]));
	const schoolsById = new Map(
		dataset.orgs.filter((org) => org.type === 'school').map((org) => [org.sourcedId, org.name])
	);
	const primaryRoles = new Map(
		dataset.roles
			.filter((row) => row.roleType === 'primary')
			.map((row) => [row.userSourcedId, row.role])
	);
	for (const user of dataset.users) {
		const primary = primaryRoles.get(user.sourcedId);
		const role =
			primary === 'siteAdministrator' ? 'admin' : emailRoleKeys.find((key) => key === primary);
		const template = role && profile.emailTemplates[role];
		if (!template) {
			user.email = `${emailPart(user.username)}@example.edu`;
			continue;
		}
		const school = schoolsByName.get(schoolsById.get(user.primaryOrgSourcedId ?? '') ?? '');
		const { address, missing, unknown } = renderEmailTemplate(template, {
			firstName: emailPart(user.givenName),
			lastName: emailPart(user.familyName),
			districtAbbreviation: profile.abbreviation,
			schoolAbbreviation: school?.abbreviation
		});
		if (missing.length || unknown.length) {
			throw new RosterInputError(
				`Check the ${role} email template for ${school?.name ?? profile.name}. ` +
					[
						missing.length && `Missing values for ${missing.join(', ')}.`,
						unknown.length && `Unknown variables ${unknown.join(', ')}.`
					]
						.filter(Boolean)
						.join(' ')
			);
		}
		user.email = address;
	}
	validateRoster(dataset);
	return dataset;
}

function emailPart(value: string): string {
	return value
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9._'-]+/g, '-')
		.replace(/\.{2,}/g, '.')
		.replace(/^\.|\.$/g, '');
}
