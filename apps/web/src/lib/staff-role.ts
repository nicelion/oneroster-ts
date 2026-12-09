import type { EnrollmentRole, RoleRow } from '@nicelion/oneroster-ts';

export const staffRoleNames = {
	aide: 'Aide',
	counselor: 'Counselor',
	districtAdministrator: 'District administrator',
	principal: 'Principal',
	proctor: 'Proctor',
	siteAdministrator: 'Site administrator',
	systemAdministrator: 'System administrator',
	teacher: 'Teacher'
} satisfies Partial<Record<RoleRow['role'], string>>;

export type StaffRole = keyof typeof staffRoleNames;

export function isStaffRole(role: string): role is StaffRole {
	return Object.hasOwn(staffRoleNames, role);
}

export const staffEnrollmentRoles: Record<StaffRole, EnrollmentRole | undefined> = {
	aide: 'aide',
	counselor: undefined,
	districtAdministrator: 'administrator',
	principal: 'administrator',
	proctor: 'proctor',
	siteAdministrator: 'administrator',
	systemAdministrator: 'administrator',
	teacher: 'teacher'
};
