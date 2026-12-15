import type { Roster, RoleRow } from '#lib/roster.js';

// The binding permits only one primary role per user and organization,
// including historical rows. Keep the original identity and dates.
export function addDatedRole(dataset: Roster, next: RoleRow & { beginDate: string }) {
	if (next.roleType === 'primary') {
		for (const previous of dataset.roles) {
			if (
				previous.userSourcedId === next.userSourcedId &&
				previous.orgSourcedId === next.orgSourcedId &&
				previous.roleType === 'primary' &&
				previous.endDate &&
				previous.endDate <= next.beginDate
			) {
				previous.roleType = 'secondary';
			}
		}
	}
	dataset.roles.push(next);
}
