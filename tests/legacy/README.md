# Frozen legacy engine (commit fadb468)

Verbatim copies of the original `app/utils` maths, kept ONLY so that
`tests/legacy-defects.test.ts` can keep demonstrating the audited defects.
The single edit is adding `.ts` to import paths so Node can load them.
`harness.ts` is a headless port of the original `useSimulation` interval body.
Nothing in the application may import from this folder.
