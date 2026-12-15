import type { SchoolConfig } from "./config.js";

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

export function planCourses(counts: { classes: number; courses: number }, courses?: SchoolConfig["courses"], terms?: string[]) {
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
