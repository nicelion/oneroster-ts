import { RosterInputError } from './district-roster';

export function endAssignmentOn(
	assignment: { sourcedId: string; beginDate?: string; endDate?: string },
	date: string
) {
	if (assignment.beginDate === date) {
		throw new RosterInputError(
			`Cannot end assignment ${assignment.sourcedId} on the day it begins. Choose a later Effective date.`
		);
	}
	assignment.endDate = date;
}
