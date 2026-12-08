<script lang="ts">
	import { resolve } from '$app/paths';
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
<h1 class="mt-4 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">{title}</h1>

{#key form ?? data}
	<DistrictProfileForm initial={form?.values ?? data.values} error={form?.error} />
{/key}
