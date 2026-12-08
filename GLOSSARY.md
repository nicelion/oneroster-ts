# OneRoster

This project works with OneRoster data and uses synthetic districts to test ingestion.

## Language

**District profile**

The saved setup for a simulated district, including its schools and the settings used to create its **Baseline roster**.

**Baseline roster**

The first **Roster snapshot** for a district, generated from its **District profile**.

**Roster snapshot**

The district’s complete roster at a particular revision.

**Bulk export**

A OneRoster CSV ZIP representing the included records as of one **Roster snapshot**. Every reference in the package resolves to a record in that package.

**Delta export**

A OneRoster CSV ZIP containing timestamped changes between a preceding **Roster snapshot** and a later one.
