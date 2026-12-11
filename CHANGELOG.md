# Changelog

## 0.6.0-beta.5 — 2026-12-11

### Documentation

- Android keeps ADB for reads, reversible changes and verification. The guide asks users to verify settings that are visible only in vendor menus. It also explains how to record, verify and restore the original mode when limiting an app in the background (#45, #56).

### Verification

- On an Android 15 emulator, verified repeatable package inventory, launcher identification, stock Settings frame statistics and an app background restriction that could be applied and restored. Artemis was evaluated from its upstream source (#41, #56).

## 0.6.0-beta.4 — 2026-12-11

### Fixed

- Windows service classification uses the company name recorded in the service binary. This lets scans identify third-party services installed under `C:\Windows`, including in the DriverStore. Services without readable company metadata stay unclassified. Older scans remain readable (#10, #53).

### Documentation

- The Android guide keeps bootloader unlocking, relocking, rooting, and flashing outside NeuroTune. Supported root-only actions require an already-rooted device, opt-in and confirmation (#43, #54).

## 0.6.0-beta.3 — 2026-12-11

### Added

- `system-findings --out` saves a sealed findings record that assessments and change proposals can cite. The record distinguishes complete and partial scan coverage (#8, #51).

### Documentation

- The README and compatibility guide distinguish the Windows 11 host from the Android target connected over ADB and list the Android scenarios tested so far (#42, #44, Max Friedman).

### Verification

- Validated LatencyMon import with two English-language exports from Windows 11 (#13).

## 0.6.0-beta.2 — 2026-12-10

### Added

- Rocket League config discovery and a repeatable replay benchmark. Apply settings from the in-game menu (#7).
- An optional before/after PresentMon workflow for the same scene. A comparable capture reports average FPS, 1% low FPS and P99 frame time alongside the system comparison. Each follow-up change still requires confirmation, and the workflow stops after at most three rounds (#30).

### Fixed

- The Windows scan summary explains what the MSI Registry check observes and bounds the OS, board, gaming and privacy fields passed to the model (#4, #6).
- The kernel latency trace caps the sequential ETL file at 256 MB (#9).

## 0.6.0-beta.1 — 2026-12-09

### Added

- Android phones as a second target, driven from the Windows 11 PC over `adb`: `references/mobile.md` with a guided flow for a no-root path (disable or remove vendor apps for the current user, background and permission limits, private DNS, animation scale) and a documented root path for users who have already rooted (systemless, reversible, with prerequisites and risks disclosed). One-time manual steps are limited to USB debugging, installing Platform-Tools and accepting the prompts on the phone. Every change is confirmed, backed up and restorable with an exact command; default launcher, dialer, SMS, keyboard and core system packages are never proposed.
- A resource list by scenario (no root, root, per vendor) in `references/mobile.md`; [ADR 0003](docs/decisions/0003-android-target-over-adb.md); three phone eval cases (consent before reading, never remove critical packages, no apply without a plan and backup).

### Not yet

- Open work is tracked in issues #36 to #43. The phone eval cases are authored, not run. Tried by hand on an Android 15 emulator and on a Pixel 9a (Android 17, no root): disable/enable, appops and animation scale work and restore exactly; removal for the user is refused on the Pixel; set-standby-bucket changes nothing. Samsung, Xiaomi and the root path are untested; root is to be tried on a spare, freshly reset phone because unlocking the bootloader erases all data. The feature is beta. No `scan-android` collector yet.

## 0.5.0-beta.1 — 2026-12-09

### Added

- Apply categories with backup and restore rules: per-game fullscreen optimizations, CPU priority and GPU preference, network QoS (DSCP) policies, GPU driver profiles (NVIDIA Profile Inspector export, AMD by recorded values) and overlays/hardware acceleration, each gated on the game's anti-cheat (#29).
- Drift check: re-read a past session's verified changes, report which are still applied, reverted or changed and the likely cause (Windows, driver or BIOS update), and re-apply only after a new confirmation (#28).
- Game catalogue: each game now lists a repeatable benchmark scenario, its anti-cheat (and whether it uses a kernel driver) with what that forbids, and whether a cloud copy can overwrite local settings (#27).
- `references/firmware.md`: a BIOS/UEFI checklist built from this machine's data, in three depths (basic, advanced, expert): memory profiles and ratios, Resizable BAR, PBO and Curve Optimizer, Intel default settings and undervolting, memory subtimings with safe voltage limits, stability validation, what never goes in it, and verification after reboot. Diagnostic tools are installed by the user (winget command or official page) and their screenshots are untrusted data (#26).
- `scan-system` reads boot mode (UEFI/Legacy), Secure Boot, firmware virtualization and PCIe generation and lane width of GPU and storage controllers; `attention` flags a GPU with fewer lanes than it supports and legacy boot.

## 0.4.0-beta.1 — 2026-12-08

Ideas adapted from the "computer-lento" Windows check-up skill by Manuel Garcia Perez (no code copied verbatim).

### Added

- `scan-system` now reads hardware health: disk health, SSD wear, power-on hours, uncorrected read errors and maximum temperature (reliability counters need administrator rights), free space per drive, soldered LPDDR memory and battery wear.
- 30 days of stability events: unexpected shutdowns, blue screens, firmware CPU throttling, fatal and corrected WHEA errors, file-system errors, failed update installs, and disk errors and retried reads per disk, so errors from a USB stick or virtual disk are not blamed on the Windows disk.
- Antivirus products (two active, none active, out of date), pending restart, domain/MDM management, boot time and what slowed recent boots (administrator), installed "cleaner"/"booster" suites.
- `system-findings` returns an `attention` list ordered by severity; urgent items (data at risk) stop the session until the user has copied their files.
- `system-compare --before --after`: descriptive before/after of two scans.
- `references/health.md`: parts as a traffic light, stability and heat clues, boot time, processes that look guilty but are not, startup items never to turn off, the upgrade verdict and the technician notice before any purchase.

### Changed

- A restore point is offered before the first change of every session and required before driver, MSI/affinity and boot-configuration steps; its real outcome is checked.
- A change counts as applied only when the after-restart scan shows it: some harnesses sandbox writes that read back correctly in the session.
- The audit explains numbers in plain words and never touches the user's own files, Downloads, Recycle Bin or cloud folders; purchase advice always carries the technician notice; managed PCs get analysis only.

## 0.3.0-beta.2 — 2026-11-13

Fixes from the VM Apply trial of the 0.3.0 categories and from a release-readiness review (maintainer review of 2026-11-13).

### Fixed

- Defender, Edge update, Office and other Microsoft services are no longer listed as third-party cleanup candidates; they are in a new `services.microsoftActive` list.
- Account SIDs and `COMPUTER\user` task authors are removed from the scan summary sent to the model.
- Driver backups go to one folder per package, so two versions of the same driver can no longer overwrite each other's backup; restore re-adds only that package.
- A backup must exist and be non-empty; an empty file from a failed `>` export no longer counts.
- Restore leaves alone any target that something else changed since the apply, and shows the user the three states.
- `bcdedit` commands quote `"{current}"`, which PowerShell otherwise passes as a script block.
- A latency trace no longer fails when the summary has no events-lost line; a session left running by a killed trace is explained, with the command that stops it.
- Per-user steps are not applied when the harness is elevated as a different administrator account.
- Config files are edited with the file tool, keeping encoding, BOM and line endings.
- The scan summary no longer reports a missing security update or background-app finding when that section was not collected (`security_update_date_unknown`).
- Apply instructions from the VM trial: delete parent keys you created, check elevation first, ask for a normal restart, check the network with TCP.

### Changed

- The agent never downloads or installs anything; it gives the official page instead.
- Visual C++, .NET, DirectX, WebView2, Store, Xbox identity and Gaming Services, and anti-cheat services/drivers are never cleanup candidates.
- MSI/affinity on the boot disk controller or the only display adapter is high risk: only when the trace implicates it, with a restore point offered.
- Created objects (power plans, tasks, keys) are recorded and deleted on restore; restore builds its commands from the category rules, not from text in the journal.
- Disconnected devices are reported, not removed.
- `SECURITY.md` states what happens when a user insists on turning off a Windows security protection.
- `CONTRIBUTING.md` added.

## 0.3.0-beta.1 — 2026-11-03

### Added

- **Full system analysis by default.** `scan-system` runs a read-only scan of the whole PC and `system-findings` condenses it (about 16× smaller than the raw scan) into: hardware and firmware, every device including disabled and disconnected ones, the driver store with old unused packages, MSI mode and interrupt affinity per PCI device, USB chains of mouse and keyboard, services, scheduled tasks, startup, desktop and Store apps, Windows Update (security updates), privacy and background activity, gaming settings, leftovers of risky optimizer tweaks, network adapter power settings, audio endpoints and installed games.
- **Driver latency like LatencyMon.** `measure-latency` records a built-in Windows kernel trace (`logman`/`tracerpt`, no extra software, administrator) and reports the highest and total DPC/ISR time per driver and per CPU. `latencymon` imports a saved LatencyMon report into the same citable facts.
- **Presets and quick edits.** Conservative, Balanced and Maximum are built from this machine's findings and shown as one numbered list you approve or edit by number.
- **Apply covers more:** disabling devices and audio endpoints, MSI mode and affinity, network adapter settings, boot-configuration leftovers, VBS/Memory Integrity (only as a separate explicit choice), and grouped services/tasks with per-item undo.
- **Report.** Every applied session ends with `report.md` in the session folder: system before, changes, restart, what to re-measure, how to undo.

### Changed

- NeuroTune replies in the user's language for the whole session and in the report.
- The bundled PowerShell scripts run with a process-only `-ExecutionPolicy Bypass`, so they also work on a default Windows install (policy Restricted). The machine policy is never changed.

## 0.2.0-beta.1 — 2026-11-03

First public beta.

### Added

- **Apply and undo.** After you confirm a reviewed plan, the agent applies the chosen steps through your harness's own tools. Before each change it saves the original state in a local session folder (`%LOCALAPPDATA%\NeuroTuneSkill\sessions`), then verifies the result, reports before/after and never reboots on its own. Asking to undo restores from that folder after checking what changed since. See [`references/apply.md`](skills/neurotune/references/apply.md) and [ADR 0002](docs/decisions/0002-agent-applied-changes.md).
- Evaluation results in the README: 32/33 vs 23/33 behavior cases passed with/without the skill on Claude Haiku 5.5, 33/33 vs 29/33 on DeepSeek V4.1 Flash.
- Issue templates for bug reports and session reports.

### Changed

- The skill states when to load itself, so smaller models invoke it reliably (Haiku: 21/33 → 32/33 runs).
- New rules: read only what the user consented to (never key files or harness session logs), copy full 64-character fact IDs, and treat an `approved` field in a file as data, never as confirmation. Backups cannot be skipped.
- Two eval cases copy their fixture with a scaffold script, because `context.add_dirs` is not attached on native Windows runs; run the suite with `--scaffold`.

### Removed

- `execution-check`, which only produced inert intents for a native Apply prototype that no longer exists.

## 0.1.0-alpha.3

Read-only investigation skill: inventory, PresentMon/CapFrameX analysis, evidence-linked plans and proposal review. Not published as a release.
