import {
	sourcedIdSchema,
	type AcademicSessionRow,
	type OneRosterDataset,
	type SourcedId
} from '@nicelion/oneroster-ts';
import type {
	CopyClassSchedule,
	CreateSchoolYear,
	SessionDates
} from '#lib/school-year-scenario.js';
import { RosterInputError } from './district-roster';

function allocateId(used: Set<string>, base: string) {
	let id = base;
	for (let suffix = 2; used.has(id); suffix++) id = `${base}-${suffix}`;
	used.add(id);
	return sourcedIdSchema.parse(id);
}

function isDate(value: string) {
	const date = new Date(`${value}T00:00:00.000Z`);
	return (
		/^\d{4}-\d{2}-\d{2}$/.test(value) &&
		Number.isFinite(date.getTime()) &&
		date.toISOString().slice(0, 10) === value
	);
}

function validateSession({ title, startDate, endDate }: SessionDates, label: string) {
	if (!title.trim()) throw new RosterInputError(`Enter a name for ${label}.`);
	if (!isDate(startDate) || !isDate(endDate) || startDate >= endDate) {
		throw new RosterInputError(`Enter valid dates for ${label}, with the end after the start.`);
	}
}

export function createSchoolYear(dataset: OneRosterDataset, operation: CreateSchoolYear) {
	validateSession(operation, 'the school year');
	if (operation.terms.length === 0) {
		throw new RosterInputError('Enter at least one term for the school year.');
	}

	const used = new Set<string>(dataset.academicSessions.map(({ sourcedId }) => sourcedId));
	const schoolYear = operation.endDate.slice(0, 4);
	const year: AcademicSessionRow = {
		sourcedId: allocateId(used, `school-year-${schoolYear}`),
		title: operation.title.trim(),
		startDate: operation.startDate,
		endDate: operation.endDate,
		type: 'schoolYear',
		parentSourcedId: '',
		schoolYear,
		status: '',
		dateLastModified: ''
	};
	const terms = operation.terms.map<AcademicSessionRow>((term, index) => {
		validateSession(term, `term ${index + 1}`);
		if (term.startDate < year.startDate || term.endDate > year.endDate) {
			throw new RosterInputError(`Term ${index + 1} must fall within the school year.`);
		}
		return {
			...term,
			title: term.title.trim(),
			sourcedId: allocateId(used, `${year.sourcedId}-term-${index + 1}`),
			type: 'term',
			parentSourcedId: year.sourcedId,
			schoolYear,
			status: '',
			dateLastModified: ''
		};
	});
	dataset.academicSessions.push(year, ...terms);
	return { year, terms };
}

function savedCalendar(dataset: OneRosterDataset, yearId: string, label: string) {
	const year = dataset.academicSessions.find(
		(row) => row.type === 'schoolYear' && row.sourcedId === yearId
	);
	if (!year) throw new RosterInputError(`Choose a saved ${label} school year.`);
	const terms = dataset.academicSessions.filter(
		(row) => row.type === 'term' && row.parentSourcedId === year.sourcedId
	);
	return { year, terms };
}

export function copyClassSchedule(
	dataset: OneRosterDataset,
	operation: CopyClassSchedule,
	createdCalendar?: ReturnType<typeof createSchoolYear>
) {
	const origin = savedCalendar(dataset, operation.sourceYearId, 'source');
	const { destination } = operation;
	const target =
		destination.kind === 'created'
			? createdCalendar
			: savedCalendar(dataset, destination.yearId, 'destination');
	if (!target) throw new RosterInputError('Add the destination school year to this scenario.');
	const termMappings =
		destination.kind === 'saved'
			? destination.termMappings
			: destination.termMappings.map(({ sourceTermId, destinationTerms }) => ({
					sourceTermId,
					destinationTerms: destinationTerms.map((index) => target.terms[index]?.sourcedId ?? '')
				}));
	if (origin.year.sourcedId === target.year.sourcedId) {
		throw new RosterInputError('Choose a destination school year different from the source.');
	}

	const targetTermsBySource = new Map<string, Set<SourcedId>>();
	for (const mapping of termMappings) {
		if (!origin.terms.some((term) => term.sourcedId === mapping.sourceTermId)) {
			throw new RosterInputError('Choose a source term from the source school year.');
		}
		const terms = targetTermsBySource.get(mapping.sourceTermId) ?? new Set<SourcedId>();
		for (const destinationId of mapping.destinationTerms) {
			const term = target.terms.find((row) => row.sourcedId === destinationId);
			if (!term)
				throw new RosterInputError('Choose destination terms from the destination school year.');
			terms.add(term.sourcedId);
		}
		targetTermsBySource.set(mapping.sourceTermId, terms);
	}

	const sourceCourses = dataset.courses.filter(
		(course) => course.schoolYearSourcedId === origin.year.sourcedId
	);
	const sourceCourseIds = new Set(sourceCourses.map((course) => course.sourcedId));
	const sections = dataset.classes.flatMap((row) => {
		if (!sourceCourseIds.has(row.courseSourcedId)) return [];
		const terms = row.termSourcedIds.flatMap((id) => [...(targetTermsBySource.get(id) ?? [])]);
		return terms.length ? [{ row, terms: [...new Set(terms)] }] : [];
	});
	if (!sections.length)
		throw new RosterInputError('Map a source term with classes to at least one destination term.');

	const coursesToCopy = new Set(sections.map(({ row }) => row.courseSourcedId));
	const usedCourseIds = new Set<string>(dataset.courses.map((row) => row.sourcedId));
	const usedClassIds = new Set<string>(dataset.classes.map((row) => row.sourcedId));
	const newCourseIds = new Map<SourcedId, SourcedId>();
	for (const course of sourceCourses) {
		if (!coursesToCopy.has(course.sourcedId)) continue;
		const sourcedId = allocateId(
			usedCourseIds,
			`copy-course-${target.year.schoolYear}-${newCourseIds.size + 1}`
		);
		newCourseIds.set(course.sourcedId, sourcedId);
		dataset.courses.push({ ...course, sourcedId, schoolYearSourcedId: target.year.sourcedId });
	}

	for (const [index, { row, terms }] of sections.entries()) {
		dataset.classes.push({
			...row,
			sourcedId: allocateId(usedClassIds, `copy-class-${target.year.schoolYear}-${index + 1}`),
			courseSourcedId: newCourseIds.get(row.courseSourcedId)!,
			termSourcedIds: terms
		});
	}
}
