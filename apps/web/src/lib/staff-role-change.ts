import type { OneRosterDataset, RoleRow } from '@nicelion/oneroster-ts';
import { classTermDates, isActiveOn, isEnrollmentActiveOn } from './assignment-dates.js';
import { isStaffDepartureRole, type StaffDepartureRole } from './district-departure.js';

export type TeachingAssignmentChoice = {
	enrollmentId: string;
	action: 'end' | 'continue';
};

export type StaffRoleChange = {
	kind: 'staff-role-change';
	userId: string;
	sourceRoleId: string;
	replacementRole: StaffDepartureRole;
	teachingAssignments: readonly TeachingAssignmentChoice[];
};

export type StaffRoleChangeFields = {
	selected: boolean;
	userId: string;
	sourceRoleId: string;
	replacementRole: string;
	teachingAssignments: { enrollmentId: string; action: string }[];
};

export const teachingAssignmentFieldPrefix = 'staffRoleChange.teachingAssignments.';

export type StaffRoleRoster = Pick<
	OneRosterDataset,
	'academicSessions' | 'classes' | 'enrollments' | 'roles' | 'orgs'
>;

export function activeStaffRoles(roster: Pick<StaffRoleRoster, 'roles' | 'orgs'>, date: string) {
	const staffOrgIds = new Set(
		roster.orgs
			.filter(({ type }) => type === 'school' || type === 'district')
			.map(({ sourcedId }) => sourcedId)
	);
	return roster.roles.filter(
		(row): row is RoleRow & { role: StaffDepartureRole } =>
			staffOrgIds.has(row.orgSourcedId) && isStaffDepartureRole(row.role) && isActiveOn(row, date)
	);
}

export function activeTeachingAssignments(roster: StaffRoleRoster, userId: string, date: string) {
	const terms = classTermDates(roster);
	return roster.enrollments.filter(
		(row) =>
			row.userSourcedId === userId &&
			row.role === 'teacher' &&
			isEnrollmentActiveOn(row, date, terms)
	);
}
