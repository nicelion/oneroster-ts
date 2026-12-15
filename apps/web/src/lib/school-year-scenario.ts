export type SessionDates = {
	title: string;
	startDate: string;
	endDate: string;
};

export type CreateSchoolYear = SessionDates & {
	kind: 'create-school-year';
	terms: readonly SessionDates[];
};

type TermMapping<Reference> = {
	sourceTermId: string;
	destinationTerms: readonly Reference[];
};

export type CopyClassSchedule = {
	kind: 'copy-class-schedule';
	sourceYearId: string;
	destination:
		| { kind: 'saved'; yearId: string; termMappings: readonly TermMapping<string>[] }
		/** For a year created in this run, destination terms use zero-based indexes. */
		| { kind: 'created'; termMappings: readonly TermMapping<number>[] };
};

export type SchoolYearOption = {
	sourcedId: string;
	title: string;
	terms: (SessionDates & { sourcedId: string; hasClasses: boolean })[];
};

export type SchoolYearFields = {
	create: boolean;
	year: SessionDates;
	terms: SessionDates[];
	copy: boolean;
	sourceYearId: string;
	destination: string;
	termMappings: TermMapping<string>[];
};

export const blankSession = (): SessionDates => ({ title: '', startDate: '', endDate: '' });
