<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Districts | OneRoster</title>
</svelte:head>

<div class="flex flex-wrap items-end justify-between gap-4">
	<div>
		<h1 class="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Districts</h1>
		<p class="mt-2 text-slate-600">
			Set up synthetic districts for local OneRoster ingestion tests.
		</p>
	</div>
	<a href={resolve('/districts/[id]', { id: 'new' })} class="primary-button">
		<span aria-hidden="true">+</span> New district
	</a>
</div>

{#if data.districts.length}
	<ul aria-label="Saved districts" class="mt-8 grid gap-4 sm:grid-cols-2">
		{#each data.districts as district (district.id)}
			<li class="min-w-0">
				<a
					href={resolve('/districts/[id]', { id: district.id })}
					class="group flex h-full items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 hover:border-teal-700"
				>
					<div class="min-w-0">
						<h2 class="text-lg font-semibold wrap-anywhere group-hover:text-teal-800">
							{district.name}
						</h2>
						<p class="mt-1 text-sm text-slate-600">
							{district.schoolCount}
							{district.schoolCount === 1 ? 'school' : 'schools'}
						</p>
					</div>
					<span class="text-lg text-teal-800" aria-hidden="true">→</span>
				</a>
			</li>
		{/each}
	</ul>
{:else}
	<div
		class="mt-8 rounded-xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center"
	>
		<h2 class="font-semibold text-slate-900">No districts yet</h2>
	</div>
{/if}
