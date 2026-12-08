import type { RoleRow } from '@nicelion/oneroster-ts';

export const staffDepartureRoles = {
	aide: 'Aide',
	counselor: 'Counselor',
	districtAdministrator: 'District administrator',
	principal: 'Principal',
	proctor: 'Proctor',
	siteAdministrator: 'Site administrator',
	systemAdministrator: 'System administrator',
	teacher: 'Teacher'
} satisfies Partial<Record<RoleRow['role'], string>>;

export type StaffDepartureRole = keyof typeof staffDepartureRoles;

export function isStaffDepartureRole(role: string): role is StaffDepartureRole {
	return Object.hasOwn(staffDepartureRoles, role);
}

export type DistrictDeparture = { kind: 'departure'; count: number } & (
	| { group: 'student'; schoolId: string; grade: string }
	| { group: 'staff'; orgId: string; role: StaffDepartureRole }
);

export type DepartureGroup = DistrictDeparture['group'];

export type DepartureFields = {
	selected: boolean;
	orgId: string;
	qualification: string;
	count: string;
};

export const departureFieldPrefixes = {
	student: 'studentDeparture',
	staff: 'staffDeparture'
} satisfies Record<DepartureGroup, string>;
