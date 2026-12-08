<script lang="ts">
	import type { UserRow } from '@nicelion/oneroster-ts';

	let {
		users,
		userId = '',
		enabledUser = 'false'
	}: {
		users: Pick<UserRow, 'sourcedId' | 'givenName' | 'familyName' | 'enabledUser'>[];
		userId?: string;
		enabledUser?: string;
	} = $props();
</script>

<div class="mt-4 grid gap-4 sm:grid-cols-2">
	<label class="text-sm font-semibold">
		User
		<select name="access.userId" class="form-input" value={userId} required>
			<option value="" disabled>Choose a user</option>
			{#each users as user (user.sourcedId)}
				<option value={user.sourcedId}>
					{user.givenName}
					{user.familyName} ({user.sourcedId}, {user.enabledUser === 'true'
						? 'enabled'
						: 'disabled'})
				</option>
			{/each}
		</select>
	</label>
	<label class="text-sm font-semibold">
		Access after the change
		<select name="access.enabledUser" class="form-input" value={enabledUser}>
			<option value="false">Disabled</option>
			<option value="true">Enabled</option>
		</select>
	</label>
</div>
