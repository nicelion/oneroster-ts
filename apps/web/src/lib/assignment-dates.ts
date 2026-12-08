import type { EnrollmentRow, OneRosterDataset } from '@nicelion/oneroster-ts';

type AssignmentDates = { beginDate: string; endDate: string };

export function isActiveOn({ beginDate, endDate }: AssignmentDates, date: string) {
	return (!beginDate || beginDate <= date) && (!endDate || date < endDate);
}

export function classTermDates(dataset: OneRosterDataset) {
	const sessions = new Map(dataset.academicSessions.map((session) => [session.sourcedId, session]));
	return new Map(
		dataset.classes.map((section) => [
			section.sourcedId,
			section.termSourcedIds.flatMap((id) => {
				const session = sessions.get(id);
				return session ? [{ beginDate: session.startDate, endDate: session.endDate }] : [];
			})
		])
	);
}

export function isEnrollmentActiveOn(
	enrollment: EnrollmentRow,
	date: string,
	termsByClass: ReturnType<typeof classTermDates>
) {
	return (
		isActiveOn(enrollment, date) &&
		(termsByClass.get(enrollment.classSourcedId)?.some((term) => isActiveOn(term, date)) ?? false)
	);
}
