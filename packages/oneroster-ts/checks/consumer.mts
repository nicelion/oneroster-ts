import { createOneRoster, type RecordId } from "@nicelion/oneroster-ts";

const result = createOneRoster({ version: "1.2" }).parse(new Uint8Array());
if (result.valid) {
  const id: RecordId<"users"> = result.data.files["roles.csv"]!.rows[0]!.userSourcedId;
  // @ts-expect-error A user reference cannot identify a course.
  const course: RecordId<"courses"> = id;
}
