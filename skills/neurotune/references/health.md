# Hardware health, stability and the upgrade verdict

Read this when `system-findings` has an `attention` list, or the user asks whether a part is failing or whether to upgrade or replace the PC. Everything here comes from what Windows reports about itself: it cannot see dust, fans or real temperatures, and it can be wrong about a fault or a part. Say so whenever it matters.

## Attention list

`attention` is sorted by severity. Present it in that order, before any tuning:

- **urgent** — data at risk (`disk_not_healthy`, `ssd_wear_90_percent`, `uncorrected_read_errors`, `disk_errors_logged`, `file_system_errors`). Stop here: before any change, the user copies their important files (photos, documents, saves, configs) to another disk or the cloud and tells you it is done. No disk repair commands (`chkdsk /f` or `/r` stresses a dying disk), no plan, until then.
- **high** — slows the PC or leaves it exposed (`windows_on_hdd`, `windows_on_emmc`, `system_drive_almost_full`, `two_antivirus_active`, `no_antivirus_active`, `fatal_hardware_errors`, `windows_10_end_of_support`).
- **medium** — worth fixing or explaining.
- **info** — context. `*_disconnected_disk` means the errors came from a disk that is not connected now (a USB stick, a card, a virtual disk): mention it, do not alarm about the Windows disk.

## Parts, as a traffic light

Give each part 🟢 🟡 🔴 with one plain sentence. Never invent a reading that is missing.

| Part | 🟢 | 🟡 | 🔴 |
|---|---|---|---|
| Disk | SSD, health `Healthy`, wear under 70%, no errors | wear 70–89%; `disk_retried_reads` alone (often a cable or controller, an early sign); Windows on a healthy HDD (healthy but slow) | health not `Healthy`; wear 90%+; uncorrected read errors; `disk_errors_logged` or `file_system_errors` on a connected disk |
| Memory | 16 GB+ for gaming, normal use at idle | 8 GB, or one module (single channel), or below rated speed | 8 GB or less and full while gaming, or soldered (`lpddr_memory_is_soldered`) 8 GB on a gaming laptop |
| Battery | 80%+ of design capacity | 60–79% | under 60%, if the laptop runs on battery |
| Heat | no clue | one clue | clues from Windows and from the user agree |

- `wearReported: false` means the disk does not report wear to Windows: say "not reported", never "as new". Health `Healthy` and no errors keep it green.
- `temperatureMaxC` is the disk's highest recorded temperature, not now. 80 °C+ on an NVMe drive is a heat clue (airflow, missing heatsink), not a fault.
- `lpddr_memory_is_soldered` is certain. For other memory the slot names prove nothing: check the exact model's manual for soldered memory, free slots and maximum capacity.
- **Swollen battery** (lifted touchpad, case that does not close, laptop that rocks on a table): danger. The user shuts down, unplugs, and takes it to a technician. Nothing else happens in this session.

## Stability clues

- `unexpected_shutdowns` also count a held power button or a drained battery: ask before calling it a fault.
- `bug_checks`: note the count; frequent ones point to drivers or hardware. Do not touch drivers outside the reviewed plan.
- `fatal_hardware_errors` (WHEA 1/18): technician. Corrected WHEA events (`wheaCorrected`) alone are normal.
- `cpu_throttled_by_firmware`: the firmware lowered the CPU clock. Heat, battery saving or a weak power supply all cause it: a clue, not proof.
- **Heat** is "probable" only when Windows clues (`cpu_throttled_by_firmware`, unexplained shutdowns, `disk_reached_80c`) and the user's answers agree: loud fan, hot to the touch, fast after boot and slow after 15–20 minutes of gaming, shuts down by itself. Never say "there is dust" as a fact. The fix is clean vents and fans, and on a PC older than 4–5 years new thermal paste, by a technician. For real temperatures the user can install a monitoring tool from its official page.
- **Intel Core 13th/14th gen desktop i7/i9 and K-series i5** (e.g. i9-13900K, i7-14700, i5-13600K): Intel confirmed a voltage fault that causes crashes and blue screens, not slowness. The fix is a BIOS update with microcode 0x12B or newer, which the user installs from the board or PC vendor's page; Intel extended these CPUs' warranty by two years. Laptops and non-K i3/i5 are not affected.

## Other attention items

- `two_antivirus_active`: both scan every file, and they slow each other and the game. Keep one. A pre-installed or expired trial is uninstalled by the user from Settings → Apps; Microsoft Defender turns itself back on. If removal leaves it registered, the vendor's own removal tool, from its official page.
- `no_antivirus_active`: the user turns Defender back on (Windows Security → Virus & threat protection) before anything else.
- `optimizer_suites_installed`: "cleaners", "boosters" and driver updaters stay resident, exaggerate problems to sell upgrades and change settings without a record. Propose uninstalling them (an app removal in the plan) and never recommend one.
- `system_drive_almost_full` / `system_drive_low_space`: Windows needs about 15–20% free to update and page. The user frees space with Settings → System → Storage → Temporary files (never the Downloads box, the Recycle Bin only if they checked it). Large personal files, the Downloads folder and game installs are listed for the user to move or delete themselves; files in OneDrive/Dropbox folders are also deleted from the cloud. Moving a game library is done from its launcher.
- `restart_pending` / `no_restart_in_7_days`: with Fast Startup, Shut down resumes the same Windows session; Restart clears it. Ask for a normal restart before measuring.
- `update_install_failures`: the same update failing repeatedly matters, one failure that later succeeds does not. The user runs Windows Update; if it keeps failing with one code, look the code up on Microsoft's site. The standard repair, elevated, one at a time: `DISM /Online /Cleanup-Image /RestoreHealth` then `sfc /scannow`.
- `windows_10_end_of_support`: Windows 10 consumer support ended on 14 October 2025 and its consumer extended security updates on 13 October 2026. Not the cause of slowness, but it changes the verdict. Check Windows 11 eligibility (CPU on Microsoft's list, TPM 2.0, Secure Boot, 4 GB, 64 GB); no workarounds to install it on unsupported hardware.
- `managed_pc` (domain or MDM): a work or school PC. Do the analysis only, for the user to take to whoever manages it, unless the user says they administer it themselves.

## Boot time

`boot` needs an administrator scan. `totalSeconds` is until Windows finished loading after sign-in: that is when the PC stops being slow. With an SSD the desktop usually arrives in 15–40 seconds, with an HDD in 60–180. Empty `recent` means Windows has not recorded a boot, not that boot is fast. `degradedBy` lists what Windows saw slowing recent boots: cross it with the startup list. A program in it that does not start by itself is one the user opens right after boot.

## Processes that look guilty but are not

Usually Windows doing normal work that ends by itself if the PC stays on and plugged in for 15–30 minutes: Antimalware Service Executable (`MsMpEng`) during a scan, Windows Modules Installer Worker (`TiWorker`) after updates, `SearchIndexer` after many new files, `System`, `dwm`, many `svchost`. One high sample is not evidence: sample again before blaming a process.

## Startup items never to turn off

Security and antivirus; audio suites (Realtek, Waves, Dolby, Nahimic); touchpad, hotkey and pen software (Synaptics, ELAN, vendor hotkeys); Bluetooth and Windows Hello parts; password managers, VPNs and backup tools in use; cloud sync (OneDrive, Google Drive, Dropbox) when the user's files live there; anything under `C:\Windows\System32`. A startup entry with a random name in `AppData\Roaming`, `Temp` or `ProgramData`, or a misspelled Windows name, is suspicious: do not just disable it, ask the user to run a Microsoft Defender scan.

## The verdict

After the plan, or when the user asks "upgrade or replace?", give one verdict, the weightiest, and mention a second one in a line:

- **Sorted** — no urgent or high item left, parts green or harmless yellow, the before/after improved.
- **Keep it, replace the disk with an SSD** — Windows on an HDD, or a red SSD, and the rest holds.
- **Add memory** — memory is the bottleneck and the exact model has a free slot or replaceable modules.
- **Probable heat: have it cleaned** — heat is red and the parts are fine.
- **Time to replace it** — soldered memory too small for the user's games, a weak CPU for them, Windows 10 on hardware that cannot run Windows 11, or repairs costing more than about half of an equivalent new PC.

For a part, look up the exact model: which part fits (2.5" SATA, M.2 SATA or NVMe, free M.2 slot; memory type and maximum), today's indicative price with its source, the fitting cost, and an equivalent new PC for comparison. Every time you recommend buying anything, in the audit, the verdict or when the user asks mid-session, add in the same message:

> **Before buying a part or a new PC, have a technician check this one.** This analysis reads what Windows reports and can be wrong about the fault or the part. Buy nothing until a technician confirms the part is really faulty (or really the bottleneck) and that the replacement fits this model.

If a technician is needed, add what to ask: confirm the fault first; a written quote with brand, model and capacity; whether data copy or disk cloning is included; the old disk back (the user's files are on it); warranty on part and labour. Not to accept without a written reason: "everything must be reinstalled", "it's the motherboard", paid "optimization" software, an antivirus added without asking.
