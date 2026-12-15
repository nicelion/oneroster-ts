import type { Roster } from '#lib/roster.js';
import {
	isStudentActiveOn,
	terminalGrade,
	type GradeAdvancement,
	type GradeStudent,
	type Graduation
} from '#lib/grade-progression.js';
import { RosterInputError } from './district-roster';

export function gradeStudents({ users, roles }: Roster): GradeStudent[] {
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
	source: Roster,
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

export function checkAdvancement(source: Roster, operation: GradeAdvancement, effectiveDate: string) {
	const terminal = selectedActiveStudents(source, operation, effectiveDate)
		.find(({ grades }) => grades.includes(terminalGrade));
	if (terminal) {
		throw new RosterInputError(
			`Grade ${terminalGrade} requires an explicit Graduation choice for ${terminal.sourcedId}.`
		);
	}
}

export function selectGraduates(source: Roster, operation: Graduation, effectiveDate: string) {
	const students = selectedActiveStudents(source, operation, effectiveDate);
	if (students.some(({ grades }) => !grades.includes(terminalGrade))) {
		throw new RosterInputError(`Choose Grade ${terminalGrade} students for Graduation.`);
	}
	return students.map(({ sourcedId }) => sourcedId);
}

export function graduationCandidates(source: Roster, effectiveDate: string) {
	return gradeStudents(source)
		.filter(
			(student) =>
				student.grades.includes(terminalGrade) && isStudentActiveOn(student, effectiveDate)
		)
		.map(({ sourcedId }) => sourcedId);
}
