<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let districtUrl = $derived(resolve('/districts/[id]', { id: data.districtId }));
	let courseCount: number | undefined = $derived(
		form?.values ? form.values.courseCount : data.courseCount
	);
	let titles = $derived(
		(form?.values?.courseTitles ?? data.courseTitles).map((title) => ({ title }))
	);
	let availableSlots = $derived(
		courseCount !== undefined && Number.isSafeInteger(courseCount) && courseCount >= 0
			? courseCount
			: 0
	);
</script>

<svelte:head>
	<title>{data.schoolName} | OneRoster</title>
</svelte:head>

<a
	href={districtUrl}
	class="inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:underline"
>
	<span aria-hidden="true">←</span> District settings
</a>
<h1 class="mt-4 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">{data.schoolName}</h1>
<p class="mt-1 text-slate-600">{data.districtName}</p>

<form method="POST" action="?/save" use:enhance class="mt-7 max-w-4xl">
	{#if form?.error}
		<p
			role="alert"
			class="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-900"
		>
			{form.error}
		</p>
	{/if}
	<section
		aria-labelledby="course-plan"
		class="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
	>
		<h2 id="course-plan" class="text-lg font-semibold tracking-tight">Course plan</h2>
		{#if data.hasBaseline}
			<p class="mt-1 text-sm text-slate-600">
				Course setup is read-only after baseline generation.
			</p>
		{/if}
		<label class="mt-4 block max-w-48 text-sm font-medium">
			Number of courses
			<input
				class="form-input tabular-nums"
				type="number"
				name="courseCount"
				bind:value={courseCount}
				min="0"
				max={Number.MAX_SAFE_INTEGER}
				step="1"
				required
				readonly={data.hasBaseline}
			/>
		</label>

		{#if !data.hasBaseline && courseCount === 0 && data.classCount > 0}
			<p class="mt-3 text-sm text-slate-600">
				Set the class count to zero in district settings before generating a baseline with no
				courses.
			</p>
		{/if}

		{#if availableSlots > 0}
			<p class="mt-5 text-sm text-slate-600">
				Courses without a custom title get a generated title.
			</p>
		{/if}
		{#each titles.slice(0, availableSlots) as course, index (course)}
			<div class="mt-3 flex flex-wrap items-end gap-3">
				<label class="block min-w-48 flex-1 text-sm font-medium">
					Course title {index + 1}
					<input
						class="form-input"
						name="title"
						value={course.title}
						oninput={(event) => (course.title = event.currentTarget.value)}
						required
						readonly={data.hasBaseline}
					/>
				</label>
				{#if !data.hasBaseline}
					<button
						type="button"
						aria-label="Remove course title {index + 1}"
						class="min-h-9 rounded px-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-red-800"
						onclick={() => (titles = titles.filter((title) => title !== course))}
					>
						Remove title
					</button>
				{/if}
			</div>
		{/each}
		{#if !data.hasBaseline && titles.length < availableSlots}
			<button
				type="button"
				class="secondary-button mt-4"
				onclick={() => (titles = [...titles, { title: '' }])}
			>
				<span aria-hidden="true">+</span> Add course title
			</button>
		{/if}
	</section>

	{#if !data.hasBaseline}
		<div class="mt-5 flex flex-wrap items-center gap-3">
			<button class="primary-button">Save course plan</button>
			<a href={districtUrl} class="secondary-button">Cancel</a>
		</div>
	{/if}
</form>
