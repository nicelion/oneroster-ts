import { createOneRoster, type RecordId } from "@nicelion/oneroster-ts";

createOneRoster({ version: "1.2", allowUnorderedHeaders: true });
createOneRoster({ version: "1.2", ignoreUnknownHeaders: true });
createOneRoster({ version: "1.2", allowMissingOptionalHeaders: true });

const result = createOneRoster({ version: "1.2" }).parse(new Uint8Array());
if (result.valid) {
  const id: RecordId<"users"> = result.data.files["roles.csv"]!.rows[0]!.userSourcedId;
  // @ts-expect-error A user reference cannot identify a course.
  const course: RecordId<"courses"> = id;
}

if (result.valid) {
  const resource = result.data.files["resources.csv"]!.rows[0]!;
  // @ts-expect-error An authored string is not a parsed vendor resource ID.
  const resourceId: typeof resource.vendorResourceId = "book";
  // @ts-expect-error The vendor and its application have distinct identifiers.
  const vendor: typeof resource.vendorId = resource.applicationId;
}
