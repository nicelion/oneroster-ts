import { isStaffRole } from '#lib/staff-role.js';
import type { ClassPlacement, ClassPlacementFields } from '#lib/class-placement.js';
import { RosterInputError } from './district-roster';

export function readClassPlacementFields(
	fields: FormData,
	read: (name: string) => string
): ClassPlacementFields {
	return {
		selected: fields.get('classPlacement') === 'on',
		userId: read('classPlacement.userId'),
		schoolId: read('classPlacement.schoolId'),
		role: read('classPlacement.role'),
		classIds: fields.getAll('classPlacement.classIds').filter((value) => typeof value === 'string')
	};
}

export function classPlacementOperation(values: ClassPlacementFields): ClassPlacement {
	const { role } = values;
	if (role !== 'student' && !isStaffRole(role))
		throw new RosterInputError('Choose a placement role.');
	return {
		kind: 'class-placement',
		userId: values.userId,
		schoolId: values.schoolId,
		role,
		classIds: values.classIds
	};
}
