# Independent office engine implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox tracking.

**Goal** Build both plugins and the Linux service with one local engine. [Scope](../../architecture/OFFICE-INDEPENDENT.md).

**Architecture** Node 24, npm workspace, Electron Vite, Rust, Windows with Ubuntu WSL. Preserve the existing host and document contracts.

- [x] Add tests/independent-engine.test.mjs and extend tests/pack-inputs.test.mjs. Run node --test against both files, first observe external paths and missed changes.
- [x] Import audited sources and notices into engine and third-party. Preserve lock files. Install using the local offline cache. Rebuild web preloads from source.
- [x] Point scripts/dev-paths.mjs, engine.mjs, composer, native build, SheetJS, tools and input verification to local sources. Hash the new inputs and reject changed sources.
- [x] Build with npm.cmd run pack:all in an isolated directory with no sibling checkouts. Compare package contents and run npm.cmd test, npm.cmd run verify:web and npm.cmd run verify:dual -- --office. Record failures separately and never replace the installed version.
- [x] Update provenance, current manuals, alignment and verification records. Review scoped diffs, back up only migration files, clean temporary directories.

[Results and outstanding production checks](../../verification/SHARED-PACKAGES.md)
