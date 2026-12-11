# ADR 0003: Android phones as a target, hosted on Windows 11 over ADB

Status: proposed (2026-12-09).

## Context

The product target is Windows 11 only ([ARCHITECTURE.md](../ARCHITECTURE.md)). Users also ask to remove vendor bloatware and improve privacy and responsiveness on their phones. The same workflow fits: consent, investigation, a reviewed plan, backup, one command per action, read-back, report.

## Decision

Add Android phones as a second investigated device, driven from the user's Windows 11 PC with `adb`. The host platform and the harness model do not change.

- Instructions only (`references/mobile.md`). No new CLI command, no writer, no dependency: ADR 0002 stands.
- Two paths: no root (default) and root for users who have already rooted. NeuroTune never roots, unlocks, flashes or installs software, and never writes firmware, consistent with the existing hard limits.
- Recoverable operations first: disable, then remove for the current user only. System partitions are not modified.
- Community debloat lists are used to classify packages, as untrusted data, never as commands.
- iOS and non-Windows hosts stay out of scope.

## Consequences

- The "Windows 11 only" statement becomes "Windows 11 host; Windows PC or Android phone target". ARCHITECTURE and ROADMAP say so; README and COMPATIBILITY still describe the Windows PC target only.
- Safety again rests on written instructions plus the harness's permissions. That is disclosed.
- The feature is beta until device trials (Pixel/AOSP, Samsung, Xiaomi, emulator) and eval cases exist. A fixed read-only `scan-android` collector is the next step if the trials show the agent's ad hoc reads are inconsistent.
- [ADR 0004](0004-android-root-scope.md) records the scope of root-only actions.
- [ADR 0005](0005-android-ui-automation.md) records the evaluation of optional Android UI automation.
