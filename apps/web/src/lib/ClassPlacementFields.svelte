<script lang="ts">
	import type { OneRosterDataset, UserRow } from '@nicelion/oneroster-ts';
	import { classTermDates, classTermEndOn, isEnrollmentActiveOn } from '#lib/assignment-dates.js';
	import {
		activePlacementRoles,
		placementEnrollmentRole,
		type ClassPlacementFields
	} from '#lib/class-placement.js';
	import { isStaffRole, staffRoleNames } from '#lib/staff-role.js';

	let {
		roster,
		users,
		effectiveDate,
		values
	}: {
		roster: Pick<
			OneRosterDataset,
			'orgs' | 'roles' | 'classes' | 'academicSessions' | 'enrollments'
		>;
		users: Pick<UserRow, 'sourcedId' | 'givenName' | 'familyName'>[];
		effectiveDate: string;
		values?: ClassPlacementFields;
	} = $props();

	let selected = $state(false);
	let userId = $state('');
	let schoolId = $state('');
	let role = $state('');
	let classIds = $state<string[]>([]);

	const roles = $derived(effectiveDate ? activePlacementRoles(roster, effectiveDate) : []);
	const eligibleUsers = $derived(new Set(roles.map(({ userSourcedId }) => userSourcedId)));
	const selectedRoles = $derived(roles.filter((row) => row.userSourcedId === userId));
	const schools = $derived(
		roster.orgs.filter((row) =>
			selectedRoles.some(({ orgSourcedId }) => row.sourcedId === orgSourcedId)
		)
	);
	const schoolRoles = $derived([
		...new Set(selectedRoles.filter((row) => row.orgSourcedId === schoolId).map((row) => row.role))
	]);
	const terms = $derived(classTermDates(roster));
	const enrollmentRole = $derived(placementEnrollmentRole(role));
	const enrolled = $derived(
		new Set(
			roster.enrollments
				.filter(
					(row) =>
						row.userSourcedId === userId &&
						row.role === enrollmentRole &&
						isEnrollmentActiveOn(row, effectiveDate, terms)
				)
				.map(({ classSourcedId }) => classSourcedId)
		)
	);
	const classes = $derived(
		roster.classes.filter(
			(section) =>
				section.schoolSourcedId === schoolId &&
				!enrolled.has(section.sourcedId) &&
				classTermEndOn(section.sourcedId, effectiveDate, terms)
		)
	);

	$effect(() => {
		selected = values?.selected ?? false;
		userId = values?.userId ?? '';
		schoolId = values?.schoolId ?? '';
		role = values?.role ?? '';
		classIds = values?.classIds ?? [];
	});
</script>

<div class="mt-4 border-t border-slate-200 pt-4">
	<label class="flex items-center gap-2 text-sm font-semibold">
		<input
			type="checkbox"
			name="classPlacement"
			bind:checked={selected}
			class="rounded border-slate-400 text-teal-800 focus:ring-teal-700"
		/>
		Class placement
	</label>
	{#if selected}
		<p class="mt-2 text-sm text-slate-600">
			Add class enrollments for an existing student or staff member without changing their
			membership or ending prior enrollments.
		</p>
		{#if !effectiveDate}
			<p class="mt-2 text-sm text-slate-600">Choose an Effective date to see eligible people.</p>
		{/if}
		<div class="mt-3 grid gap-3 sm:grid-cols-3">
			<label class="text-sm font-semibold">
				Person to place
				<select
					class="form-input"
					name="classPlacement.userId"
					bind:value={userId}
					onchange={() => {
						schoolId = '';
						role = '';
						classIds = [];
					}}
					required
				>
					<option value="" disabled>Choose a person</option>
					{#each users.filter((user) => eligibleUsers.has(user.sourcedId)) as user (user.sourcedId)}
						<option value={user.sourcedId}>
							{user.givenName}
							{user.familyName} ({user.sourcedId})
						</option>
					{/each}
				</select>
			</label>
			<label class="text-sm font-semibold">
				Placement school
				<select
					class="form-input"
					name="classPlacement.schoolId"
					bind:value={schoolId}
					onchange={() => {
						role = '';
						classIds = [];
					}}
					required
				>
					<option value="" disabled>Choose an existing school</option>
					{#each schools as school (school.sourcedId)}
						<option value={school.sourcedId}>{school.name}</option>
					{/each}
				</select>
			</label>
			<label class="text-sm font-semibold">
				Placement role
				<select
					class="form-input"
					name="classPlacement.role"
					bind:value={role}
					onchange={() => (classIds = [])}
					required
				>
					<option value="" disabled>Choose a role</option>
					{#each schoolRoles as choice (choice)}
						<option value={choice}>
							{isStaffRole(choice) ? staffRoleNames[choice] : 'Student'}
						</option>
					{/each}
				</select>
			</label>
		</div>
		{#if role && schoolRoles.some((option) => option === role)}
			<fieldset class="mt-3 rounded-lg border border-slate-200 px-3 pb-3">
				<legend class="px-1 text-sm font-semibold">Classes to join</legend>
				{#each classes as section (section.sourcedId)}
					<label class="mt-2 flex items-center gap-2 text-sm">
						<input
							type="checkbox"
							name="classPlacement.classIds"
							value={section.sourcedId}
							bind:group={classIds}
							class="rounded border-slate-400 text-teal-800 focus:ring-teal-700"
						/>
						{section.title} ({section.sourcedId})
					</label>
				{:else}
					<p class="text-sm text-slate-600">No open classes on the Effective date.</p>
				{/each}
			</fieldset>
		{/if}
	{/if}
</div>
