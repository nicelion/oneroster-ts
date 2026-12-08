import type { OneRosterDataset } from '@nicelion/oneroster-ts';
import {
	isStudentActiveOn,
	nextDistrictGrades,
	terminalGrade,
	type GradeAdvancement,
	type GradeStudent,
	type Graduation
} from '#lib/grade-progression.js';
import { applyDistrictDeparture } from './apply-district-departure';
import { RosterInputError } from './district-roster';

export function gradeStudents({ users, roles }: OneRosterDataset): GradeStudent[] {
	const memberships = new Map<string, GradeStudent['memberships']>();
	for (const { role, userSourcedId, orgSourcedId, beginDate, endDate } of roles) {
		if (role !== 'student') continue;
		const history = memberships.get(userSourcedId) ?? [];
		history.push({ orgSourcedId, beginDate, endDate });
		memberships.set(userSourcedId, history);
	}
	return users.flatMap(({ sourcedId, givenName, familyName, grades }) => {
		const history = memberships.get(sourcedId);
		return history ? [{ sourcedId, givenName, familyName, grades, memberships: history }] : [];
	});
}

function selectedActiveStudents(
	source: OneRosterDataset,
	operation: GradeAdvancement | Graduation,
	effectiveDate: string
) {
	const selected = new Set(operation.userIds);
	if (!selected.size) {
		const action = operation.kind === 'advance-grade' ? 'advance' : 'graduate';
		throw new RosterInputError(`Choose at least one student to ${action}.`);
	}

	const students = gradeStudents(source).filter(
		(student) => selected.has(student.sourcedId) && isStudentActiveOn(student, effectiveDate)
	);
	if (students.length !== selected.size) {
		throw new RosterInputError(
			'Choose students with an active student role on the Effective date.'
		);
	}
	return students;
}

export function advanceGrades(
	source: OneRosterDataset,
	dataset: OneRosterDataset,
	operation: GradeAdvancement,
	effectiveDate: string
) {
	const students = selectedActiveStudents(source, operation, effectiveDate);
	const newGrades = new Map(
		students.map(({ sourcedId, grades }) => {
			const next = nextDistrictGrades(grades);
			if (!next) {
				throw new RosterInputError(
					grades.includes(terminalGrade)
						? `Grade ${terminalGrade} requires an explicit Graduation choice for ${sourcedId}.`
						: `No next district grade is available for ${sourcedId}.`
				);
			}
			return [sourcedId, next];
		})
	);
	for (const user of dataset.users) {
		const grades = newGrades.get(user.sourcedId);
		if (grades) user.grades = grades;
	}
}

export function graduateStudents(
	source: OneRosterDataset,
	dataset: OneRosterDataset,
	operation: Graduation,
	effectiveDate: string
) {
	const students = selectedActiveStudents(source, operation, effectiveDate);
	if (students.some(({ grades }) => !grades.includes(terminalGrade))) {
		throw new RosterInputError(`Choose Grade ${terminalGrade} students for Graduation.`);
	}
	applyDistrictDeparture(dataset, operation.userIds, effectiveDate);
}

export function graduationCandidates(source: OneRosterDataset, effectiveDate: string) {
	return gradeStudents(source)
		.filter(
			(student) =>
				student.grades.includes(terminalGrade) && isStudentActiveOn(student, effectiveDate)
		)
		.map(({ sourcedId }) => sourcedId);
}
