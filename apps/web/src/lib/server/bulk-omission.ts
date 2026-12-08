import type { OneRosterDataset } from '@nicelion/oneroster-ts';
import { RosterInputError } from './district-roster';

type User = OneRosterDataset['users'][number];

export function omissionUser({ sourcedId, givenName, familyName }: User) {
	return { sourcedId: String(sourcedId), name: `${givenName} ${familyName}` };
}

export type BulkOmission = {
	user: ReturnType<typeof omissionUser>;
	omitted: { file: 'users' | 'roles' | 'enrollments'; sourcedId: string }[];
	agentReferences: { sourcedId: string; before: string[]; after: string[] }[];
};

export function omitUser(source: OneRosterDataset, userId: string) {
	const user = source.users.find(({ sourcedId }) => sourcedId === userId);
	if (!user) throw new RosterInputError('The user is absent from this Roster snapshot.');
	const details: BulkOmission = {
		user: omissionUser(user),
		omitted: [{ file: 'users', sourcedId: userId }],
		agentReferences: []
	};
	const users = source.users
		.filter(({ sourcedId }) => sourcedId !== userId)
		.map((retained) => {
			const after = retained.agentSourcedIds.filter((sourcedId) => sourcedId !== userId);
			if (after.length === retained.agentSourcedIds.length) return retained;
			details.agentReferences.push({
				sourcedId: retained.sourcedId,
				before: retained.agentSourcedIds,
				after
			});
			return { ...retained, agentSourcedIds: after };
		});

	function keepAssignment(file: 'roles' | 'enrollments', userSourcedId: string, sourcedId: string) {
		if (userSourcedId !== userId) return true;
		details.omitted.push({ file, sourcedId });
		return false;
	}
	const dataset = {
		...source,
		users,
		roles: source.roles.filter(({ userSourcedId, sourcedId }) =>
			keepAssignment('roles', userSourcedId, sourcedId)
		),
		enrollments: source.enrollments.filter(({ userSourcedId, sourcedId }) =>
			keepAssignment('enrollments', userSourcedId, sourcedId)
		)
	};
	return { dataset, details };
}
