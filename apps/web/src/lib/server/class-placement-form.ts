import { roleRoleSchema } from '@nicelion/oneroster-ts';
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
	const role = roleRoleSchema.safeParse(values.role);
	if (!role.success) throw new RosterInputError('Choose a placement role.');
	return {
		kind: 'class-placement',
		userId: values.userId,
		schoolId: values.schoolId,
		role: role.data,
		classIds: values.classIds
	};
}
