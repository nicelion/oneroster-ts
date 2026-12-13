# OneRoster

This project works with OneRoster data and uses synthetic districts to test ingestion.

## Language

**OneRoster CSV file set**

A **Manifest** and the OneRoster data files supplied with it. The file set can contain only the **Manifest** when there are no updates.

**Manifest**

The `manifest.csv` control file. It declares the OneRoster version and whether each standard data file is absent or supplied in bulk or delta mode.

**Bulk file**

A OneRoster data file representing the authoritative set of records for that file. Its rows leave `status` and `dateLastModified` blank. References to OneRoster records resolve within the **OneRoster CSV file set**.

**Delta file**

A OneRoster data file carrying timestamped record changes. Its rows use `active` or `tobedeleted` and can reference records already held by the receiver.

**Receiver snapshot**

The OneRoster records held by a receiving application at a given point in time. A **Delta file** can refer to records in this snapshot.

**District profile**

The saved setup for a simulated district, including its schools and the settings used to create its **Baseline roster**.

**Baseline roster**

The first **Roster snapshot** for a district, generated from its **District profile**.

**Roster snapshot**

The district’s complete roster at a particular revision.

**Roster scenario**

A set of changes for one district that share an **Effective date** and produce a new **Roster snapshot**.

**Effective date**

The date on which the changes in a **Roster scenario** take effect in the simulated district.

**Class enrollment**

A dated association between a user and a class at a school, with a role in that class.

**School transfer**

A student’s move between schools in the same district, changing their school membership and **Class enrollments** while keeping the same user identity.

**Staff role**

A staff member’s dated role at a school or district, such as teacher or site administrator.

**Grade advancement**

A student’s move to the next grade level while retaining their user identity.

**District departure**

The end of a student’s or staff member’s membership in the district. Their roles and **Class enrollments** end, and their user access is disabled.

**Graduation**

A **District departure** for a student who completes their final grade.

**Disabled user**

A user whose record remains in the roster with access curtailed.

**Access-only change**

Enabling or disabling a user while preserving their roles and **Class enrollments**.

**Bulk export**

A OneRoster CSV ZIP representing the included records as of one **Roster snapshot**. Every reference in the package resolves to a record in that package.

**Bulk omission test**

An importer test using a complete **Bulk export** that deliberately excludes a previously published record so the receiver’s deletion behavior can be observed.

**Delta export**

A OneRoster CSV ZIP containing timestamped changes between a preceding **Roster snapshot** and a later one.
