# ADR 0004 — Android root is a prerequisite the user manages

Status: accepted (2026-12-11).

## Context

[ADR 0003](0003-android-target-over-adb.md) defines a default no-root path and a separate path for phones that already have root. Guided enablement could help users reach root-only features. It would also require device- and build-specific recovery procedures. Unlocking wipes user data and changes what Verified Boot permits. Apps can use device integrity signals to restrict access. See [Android device state](https://source.android.com/docs/security/features/verifiedboot/device-state) and [Play Integrity verdicts](https://developer.android.com/google/play/integrity/verdicts).

## Decision

Keep bootloader unlock, relock, rooting and flashing outside the NeuroTune workflow. When a requested change needs root and root is unavailable, explain the limitation and offer a reversible no-root option where one exists. Mention the data loss and app compatibility risks if the user asks about rooting.

Offer root-only actions only after the user opts in and the read-only root check succeeds. Use the same reviewed plan, backups, per-action confirmation and read-back required by [ADR 0002](0002-agent-applied-changes.md). A device trial on a spare phone that already has root can qualify individual actions under that workflow.
