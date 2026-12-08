import type { EnrollmentRole } from '@nicelion/oneroster-ts';
import type { StaffDepartureRole } from './district-departure.js';

export type RosterArrival = {
	kind: 'arrival';
	schoolId: string;
	count: number;
	classIds: readonly string[];
} & ({ group: 'student'; grade: string } | { group: 'staff'; role: StaffDepartureRole });

export const staffEnrollmentRoles: Record<StaffDepartureRole, EnrollmentRole | undefined> = {
	aide: 'aide',
	counselor: undefined,
	districtAdministrator: 'administrator',
	principal: 'administrator',
	proctor: 'proctor',
	siteAdministrator: 'administrator',
	systemAdministrator: 'administrator',
	teacher: 'teacher'
};

export type ArrivalGroup = RosterArrival['group'];
export type ArrivalFields = {
	selected: boolean;
	schoolId: string;
	qualification: string;
	count: string;
	classIds: string[];
};

export const arrivalFieldPrefixes = {
	student: 'studentArrival',
	staff: 'staffArrival'
} satisfies Record<ArrivalGroup, string>;
