import type { EnrollmentRow, OneRosterDataset } from '@nicelion/oneroster-ts';

type AssignmentDates = { beginDate: string; endDate: string };

export function isActiveOn({ beginDate, endDate }: AssignmentDates, date: string) {
	return (!beginDate || beginDate <= date) && (!endDate || date < endDate);
}

export function classTermDates(dataset: Pick<OneRosterDataset, 'academicSessions' | 'classes'>) {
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
	enrollment: Pick<EnrollmentRow, 'classSourcedId' | 'beginDate' | 'endDate'>,
	date: string,
	termsByClass: ReturnType<typeof classTermDates>
) {
	return (
		isActiveOn(enrollment, date) &&
		(termsByClass.get(enrollment.classSourcedId)?.some((term) => isActiveOn(term, date)) ?? false)
	);
}

export function classTermEndOn(
	classId: EnrollmentRow['classSourcedId'],
	date: string,
	termsByClass: ReturnType<typeof classTermDates>
) {
	return termsByClass.get(classId)?.reduce<string | undefined>((latest, term) => {
		if (isActiveOn(term, date) && (!latest || term.endDate > latest)) return term.endDate;
		return latest;
	}, undefined);
}
