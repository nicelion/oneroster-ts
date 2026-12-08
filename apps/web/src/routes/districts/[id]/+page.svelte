<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import DistrictProfileForm from '#lib/DistrictProfileForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let title = $derived(data.isNew ? 'New district' : 'Edit district');
</script>

<svelte:head>
	<title>{title} | OneRoster</title>
</svelte:head>

<a
	href={resolve('/')}
	class="inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:underline"
>
	<span aria-hidden="true">←</span> All districts
</a>
<div class="mt-4 flex flex-wrap items-center justify-between gap-3">
	<h1 class="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">{title}</h1>
	{#if !data.isNew}
		<div class="flex flex-wrap gap-2">
			<a
				class="secondary-button"
				href={resolve('/districts/[id]/scenarios', { id: page.params.id! })}
			>
				Roster changes
			</a>
			<a class="primary-button" href={resolve('/districts/[id]/exports', { id: page.params.id! })}>
				Roster exports
			</a>
		</div>
	{/if}
</div>

{#key form ?? data}
	<DistrictProfileForm initial={form?.values ?? data.values} error={form?.error} />
{/key}
