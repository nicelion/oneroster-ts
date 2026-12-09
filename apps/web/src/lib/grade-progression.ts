import type { RoleRow, UserRow } from '@nicelion/oneroster-ts';
import { isActiveOn } from './assignment-dates.js';

export const districtGradeSequence: readonly string[] = ['09', '10', '11', '12'];
export const terminalGrade = districtGradeSequence[districtGradeSequence.length - 1];

export type GradeAdvancement = { kind: 'advance-grade'; userIds: readonly string[] };
export type Graduation = { kind: 'graduation'; userIds: readonly string[] };

export type GradeStudent = Pick<UserRow, 'sourcedId' | 'givenName' | 'familyName' | 'grades'> & {
	memberships: Pick<RoleRow, 'orgSourcedId' | 'beginDate' | 'endDate'>[];
};

export function nextDistrictGrades(grades: readonly string[]) {
	const next: string[] = [];
	for (const grade of grades) {
		const index = districtGradeSequence.indexOf(grade);
		if (index === -1 || grade === terminalGrade) return undefined;
		next.push(districtGradeSequence[index + 1]);
	}
	return next.length ? next : undefined;
}

export function isStudentActiveOn({ memberships }: GradeStudent, date: string) {
	return memberships.some((membership) => isActiveOn(membership, date));
}
