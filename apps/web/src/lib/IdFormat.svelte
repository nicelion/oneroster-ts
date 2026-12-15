<script lang="ts">
	import { untrack } from 'svelte';
	import { sourcedIdPrefixes, type DistrictProfile, type PrefixKey } from './district-profile';

	let { entity, initial }: { entity: PrefixKey; initial: DistrictProfile<string> } = $props();
	const rule = $derived(initial.idFormats?.[entity]);
	const range = $derived(rule?.kind === 'uuid' ? undefined : rule);
	let format = $state<string>(untrack(() => rule?.kind ?? 'default'));
</script>

<fieldset class="grid content-start gap-2 text-sm">
	<legend class="mb-1 font-medium">{sourcedIdPrefixes[entity]}</legend>
	<select
		class="form-input"
		aria-label={sourcedIdPrefixes[entity] + ' ID format'}
		name="format.{entity}"
		bind:value={format}
	>
		<option value="default">Prefixed default</option>
		<option value="sequence">Sequence</option>
		<option value="uuid">Seeded UUID</option>
		<option value="template">Template</option>
	</select>
	{#if format === 'default'}
		<label>
			{sourcedIdPrefixes[entity]} prefix
			<input
				class="form-input"
				name="prefix.{entity}"
				value={initial.idPrefixes[entity] ?? ''}
				placeholder={entity}
			/>
		</label>
	{:else if format === 'sequence'}
		<label>
			Exact prefix
			<input
				class="form-input"
				name="sequencePrefix.{entity}"
				value={rule?.kind === 'sequence' ? rule.prefix : ''}
			/>
		</label>
	{:else if format === 'template'}
		<label>
			ID template
			<input
				class="form-input"
				name="template.{entity}"
				required
				value={rule?.kind === 'template' ? rule.template : ''}
				placeholder={'{year}-{sequence}'}
			/>
		</label>
	{/if}
	{#if format === 'sequence' || format === 'template'}
		<div class="grid grid-cols-3 gap-2">
			{#each ['start', 'end', 'padding'] as const as key (key)}
				<label class="capitalize">
					{key}
					<input
						class="form-input"
						type="number"
						min="0"
						name="{key}.{entity}"
						value={range?.[key]}
					/>
				</label>
			{/each}
		</div>
	{/if}
</fieldset>
