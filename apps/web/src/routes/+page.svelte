<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import { tick } from 'svelte';
	import ActionMenu from '#lib/ActionMenu.svelte';
	import type { PageProps } from './$types';

	type SavedCourse = PageProps['data']['catalogCourses'][number];

	let { data, form }: PageProps = $props();
	let courseDialog = $state<HTMLDialogElement>();
	let deleteCourseDialog = $state<HTMLDialogElement>();
	let editingCourse = $state<SavedCourse>();
	let courseToDelete = $state<SavedCourse>();
	let courseTitle = $state('');
	let courseSubjects = $state('');
	let submittingCourse = $state(false);
	let showCourseError = $state(false);

	async function openCourseDialog(course?: SavedCourse) {
		editingCourse = course;
		courseTitle = course?.title ?? '';
		courseSubjects = course?.subjects.join(', ') ?? '';
		await tick();
		courseDialog?.showModal();
	}

	async function confirmCourseDeletion(course: SavedCourse) {
		courseToDelete = course;
		await tick();
		deleteCourseDialog?.showModal();
	}

	const submitCourseForm: SubmitFunction = ({ formElement }) => {
		submittingCourse = true;
		return async ({ result, update }) => {
			try {
				if (result.type === 'redirect') formElement.closest('dialog')?.close();
				await update();
				showCourseError = result.type === 'failure';
			} finally {
				submittingCourse = false;
			}
		};
	};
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

<section aria-labelledby="courses" class="mt-10 sm:mt-12">
	<div class="flex flex-wrap items-end justify-between gap-4">
		<div>
			<h2 id="courses" class="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
				Courses
			</h2>
			<p class="mt-2 text-slate-600">
				Copy a predefined course into a school’s plan or save your own to reuse.
			</p>
		</div>
		<button
			type="button"
			class="primary-button"
			aria-haspopup="dialog"
			onclick={() => openCourseDialog()}
		>
			<span aria-hidden="true">+</span> New course
		</button>
	</div>

	{#each [{ id: 'saved-courses', label: 'Saved courses', courses: data.catalogCourses, editable: true }, { id: 'predefined-courses', label: 'Predefined courses', courses: data.predefinedCourses, editable: false }] as group (group.id)}
		<div class="mt-8">
			<h3 id={group.id} class="text-lg font-semibold">{group.label}</h3>
			{#if group.courses.length}
				<ul aria-labelledby={group.id} class="mt-3 grid gap-4 sm:grid-cols-2">
					{#each group.courses as course (course.id)}
						<li
							id="course-{course.id}"
							class="flex min-w-0 scroll-mt-4 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 target:bg-teal-50"
						>
							<div class="min-w-0">
								<h4 class="text-lg font-semibold wrap-anywhere">{course.title}</h4>
								{#if course.subjects.length}
									<p class="mt-1 text-sm wrap-anywhere text-slate-600">
										{course.subjects.join(', ')}
									</p>
								{/if}
							</div>
							{#if group.editable}
								<ActionMenu
									label="Actions for {course.title}"
									actions={[
										{ label: 'Edit', onSelect: () => openCourseDialog(course), opensDialog: true },
										{
											label: 'Delete',
											onSelect: () => confirmCourseDeletion(course),
											opensDialog: true,
											destructive: true
										}
									]}
								/>
							{/if}
						</li>
					{/each}
				</ul>
			{:else}
				<p
					class="mt-3 rounded-xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center font-semibold text-slate-900"
				>
					No saved courses yet
				</p>
			{/if}
		</div>
	{/each}
</section>

<dialog
	bind:this={courseDialog}
	aria-labelledby="course-dialog-title"
	oncancel={(event) => {
		if (submittingCourse) event.preventDefault();
	}}
	onclose={() => {
		editingCourse = undefined;
		showCourseError = false;
	}}
	class="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-6 text-slate-950 shadow-xl backdrop:bg-slate-950/40"
>
	<h2 id="course-dialog-title" class="text-lg font-semibold">
		{editingCourse ? 'Edit course' : 'New course'}
	</h2>
	<form method="POST" action="?/saveCourse" class="mt-4 space-y-3" use:enhance={submitCourseForm}>
		{#if showCourseError && form?.error}
			<p role="alert" class="text-sm font-medium text-red-800">{form.error}</p>
		{/if}
		{#if editingCourse}
			<input type="hidden" name="courseId" value={editingCourse.id} />
		{/if}
		<label class="block text-sm font-medium">
			Course title
			<input class="form-input" name="title" bind:value={courseTitle} required />
		</label>
		<label class="block text-sm font-medium">
			Subjects <span class="font-normal text-slate-600">(optional)</span>
			<input
				class="form-input"
				name="subjects"
				bind:value={courseSubjects}
				aria-describedby="catalog-subjects-help"
			/>
		</label>
		<p id="catalog-subjects-help" class="text-sm text-slate-600">Separate subjects with commas.</p>
		<div class="flex flex-wrap justify-end gap-2 pt-2">
			<button
				type="button"
				class="secondary-button"
				disabled={submittingCourse}
				onclick={() => courseDialog?.close()}
			>
				Cancel
			</button>
			<button class="primary-button" disabled={submittingCourse}>
				{editingCourse ? 'Save changes' : 'Add course'}
			</button>
		</div>
	</form>
</dialog>

<dialog
	bind:this={deleteCourseDialog}
	aria-labelledby="delete-course-title"
	aria-describedby="delete-course-description"
	oncancel={(event) => {
		if (submittingCourse) event.preventDefault();
	}}
	onclose={() => {
		courseToDelete = undefined;
		showCourseError = false;
	}}
	class="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-6 text-slate-950 shadow-xl backdrop:bg-slate-950/40"
>
	<h2 id="delete-course-title" class="text-lg font-semibold">Delete saved course?</h2>
	<p id="delete-course-description" class="mt-2 text-sm leading-relaxed text-slate-700">
		Remove <strong class="wrap-anywhere">{courseToDelete?.title}</strong> from the course catalog? Schools
		will keep any copies already in their plans.
	</p>
	<form method="POST" action="?/deleteCourse" class="mt-5" use:enhance={submitCourseForm}>
		{#if showCourseError && form?.error}
			<p role="alert" class="mb-3 text-sm font-medium text-red-800">{form.error}</p>
		{/if}
		<input type="hidden" name="courseId" value={courseToDelete?.id ?? ''} />
		<div class="flex flex-wrap justify-end gap-2">
			<button
				type="button"
				class="secondary-button"
				disabled={submittingCourse}
				onclick={() => deleteCourseDialog?.close()}
			>
				Cancel
			</button>
			<button
				class="primary-button bg-red-700 hover:bg-red-800 focus-visible:outline-red-700"
				disabled={submittingCourse}
			>
				Delete course
			</button>
		</div>
	</form>
</dialog>
