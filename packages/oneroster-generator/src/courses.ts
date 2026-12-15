import type { SchoolConfig } from "./config.js";

/** A planned course at a school after inheritance and section allocation. */
export interface ResolvedCourse {
  /** Supplied title or deterministic fallback. */
  title: string;
  /** Subject names copied to the course and all its classes. */
  subjects: string[];
  /** Names of the selected calendar terms. Unscheduled courses may omit terms. */
  terms?: string[];
  /** Number of classes to generate for this course. */
  sections: number;
}

export const defaultCourseNames = [
  "English Language Arts",
  "Mathematics",
  "Science",
  "Social Studies",
  "Computer Science",
  "Visual Arts",
  "Physical Education",
  "World Languages"
];

export function allocatedSections(classes: number, courses: number, index: number) {
  return Math.floor(classes / courses) + Number(index < classes % courses);
}

export function planCourses(counts: { classes: number; courses: number }, courses?: SchoolConfig["courses"], terms?: string[]): ResolvedCourse[] {
  return Array.from({ length: counts.courses }, (_, index) => {
    const course = courses?.[index];
    const fallback = "Course " + (index + 1);
    const title = course?.title?.trim() ? course.title : courses ? fallback : defaultCourseNames[index] ?? fallback;
    return {
      title,
      subjects: course?.subjects ?? [title],
      terms: course?.terms ?? terms,
      sections: course?.sections ?? allocatedSections(counts.classes, counts.courses, index)
    };
  });
}
