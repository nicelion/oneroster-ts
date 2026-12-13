import { z } from "zod";
import { date, extension, id, standardFields } from "./common.js";

export const gradebook = {
  "categories.csv": z.object({
    ...standardFields("categories"),
    title: z.string().min(1),
    weight: z.int().min(0).max(100).optional()
  }),
  "lineItems.csv": z
    .object({
      ...standardFields("lineItems"),
      title: z.string().min(1),
      description: z.string().optional(),
      assignDate: date,
      dueDate: date,
      classSourcedId: id<"classes">(),
      categorySourcedId: id<"categories">(),
      academicSessionSourcedId: id<"academicSessions">(),
      resultValueMin: z.number().optional(),
      resultValueMax: z.number().optional(),
      schoolSourcedId: id<"orgs">()
    })
    .refine((row) => row.dueDate >= row.assignDate, { path: ["dueDate"] })
    .refine(
      ({ resultValueMin, resultValueMax }) =>
        resultValueMin === undefined || resultValueMax === undefined || resultValueMin <= resultValueMax,
      { path: ["resultValueMax"] }
    ),
  "results.csv": z.object({
    ...standardFields("results"),
    lineItemSourcedId: id<"lineItems">(),
    studentSourcedId: id<"users">(),
    scoreStatus: z.union([
      z.enum(["exempt", "fully graded", "not submitted", "partially graded", "submitted"]),
      extension
    ]),
    score: z.number().optional(),
    scoreDate: date,
    comment: z.string().optional(),
    textScore: z.string().optional(),
    classSourcedId: id<"classes">().optional(),
    inProgress: z.boolean().optional(),
    incomplete: z.boolean().optional(),
    late: z.boolean().optional(),
    missing: z.boolean().optional()
  })
};
