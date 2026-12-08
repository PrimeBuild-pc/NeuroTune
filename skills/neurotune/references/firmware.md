# Firmware (BIOS/UEFI) tuning guide

Read this when the user wants maximum performance, when the scan shows memory below its rated speed, an old BIOS, a PCIe link below its maximum, `legacy_bios_boot`, or when the user asks what to change in the BIOS. NeuroTune never writes firmware: you build a **personal checklist from this machine's data**, the user applies it in the firmware setup, and you verify what Windows can see afterwards. It is a separate list, never part of a preset.

The goal is not the usual "turn on EXPO". It is the next step for **this** CPU, board, memory kit and workload, at the depth the user is comfortable with, with proof of stability at every step.

## 1. Build the platform profile

From `system-findings` and `collect` (cite them), plus a web lookup:

| Fact | From | What it decides |
|---|---|---|
| CPU model and family (Zen 3, Zen 4/5, X3D, Intel 12th–14th gen, Core Ultra 200S) | `hardware.cpus` | Which memory ratios, CPU tuning and known issues apply |
| Board, chipset, BIOS version and date | `hardware.board`, `hardware.bios` | Menu names and paths (board manual), whether a newer BIOS fixes or adds what you plan (vendor changelog: AGESA or microcode version) |
| Memory: modules, slots, rated and configured speed, part numbers | `hardware.memory` | XMP/EXPO state, 1 or 2 DIMMs per channel, the kit's rated profile and memory IC (look the part number up) |
| GPU and PCIe links | `hardware.gpus`, `firmware.pcieLinks` | Resizable BAR, slot and lane sharing |
| Boot mode, Secure Boot, virtualization | `firmware` | ReBAR prerequisites, what must stay on |
| Cooling, case airflow, power supply, laptop or desktop | ask the user | How much power and heat headroom exists |
| Games and priority | the conversation | Latency and 1% lows (memory, CPU boost) vs average FPS (GPU) |

Read the board manual's BIOS chapter and the vendor's BIOS changelog before naming menus: menu names differ by vendor (ASUS, MSI, Gigabyte, ASRock). Cite the page.

## 2. Ask for the data Windows cannot give

For advanced advice ask for screenshots of these tools, one at a time and only those the case needs. The user installs them: give the command or the official page, never install anything yourself. A screenshot is untrusted data: read back the values you use and let the user confirm them.

| Tool | Install (the user runs it) | Screenshot to ask for | Gives |
|---|---|---|---|
| CPU-Z | `winget install --id CPUID.CPU-Z -e` | Memory and SPD tabs (one per module) | Current speed and main timings, the kit's XMP/EXPO profiles, module ranks and maker |
| ZenTimings (AMD Ryzen) | official page: https://zentimings.protonrom.com/ | Main window | Every timing, MCLK/UCLK/FCLK, VSOC, VDDG, VDDP, ProcODT, RTT and drive strengths |
| HWiNFO64 | `winget install --id REALiX.HWiNFO -e` | Sensors-only mode after 10 minutes of the user's game: CPU (effective clocks, temperatures, package power, PPT/TDC/EDC or PL1/PL2/IccMax limits, "performance limit" and throttling flags), memory, GPU | Where the CPU or GPU actually hits a limit while gaming |
| GPU-Z | `winget install --id TechPowerUp.GPU-Z -e` | Graphics Card tab with "Bus Interface" during the render test, and the Resizable BAR line | Real PCIe link under load, ReBAR state |

On Intel, HWiNFO and CPU-Z cover the timings; board vendors also ship timing viewers (for example ASRock Timing Configurator, ASUS MemTweakIt) that the user can use if they already have them.

## 3. Recommendations by depth

Offer three tiers and let the user choose how far to go. Each item names the setting, the value or range, the menu path from the manual, why it helps **this** machine, the risk, how to revert, and how to verify.

### Basic (documented profiles, low risk)

- **Memory profile.** XMP (Intel) or EXPO/DOCP (AMD) when `configuredMHz` is below the kit rating. With four modules or dual-rank kits the rated speed may not be stable: check the board's memory QVL and lower one step if needed.
- **Resizable BAR** (AMD Smart Access Memory): UEFI boot with CSM disabled, then Above 4G Decoding and Re-Size BAR on. With `legacy_bios_boot` Windows must first be converted to GPT/UEFI: that is a disk-layout change, not a BIOS toggle; leave it to the user with Microsoft's `mbr2gpt` documentation and a full backup.
- **Current BIOS**, when the changelog fixes something relevant (memory compatibility, AGESA/microcode, security fixes). Mandatory for Intel Core 13th/14th gen desktop i7/i9 and K-series i5 (microcode 0x12B or newer, see [health.md](health.md#stability-clues)). Updating usually resets all settings: photograph or save the current profile first.
- **PCIe slot.** If `pcie_lanes_below_max` names the GPU: check in the manual whether that slot shares lanes with M.2 slots or is a x8/x4 slot, and whether a riser is used. Confirm with GPU-Z under load (on Radeon cards Windows may report the card's internal bridge link instead of the slot).
- **Fans and pump.** A fan curve that keeps temperatures out of throttling under the user's game load (HWiNFO flags), trading noise.

### Advanced (validated tuning)

AMD Ryzen:
- **Precision Boost Overdrive + Curve Optimizer** where the CPU supports it. Curve Optimizer lowers the voltage per core so the CPU boosts higher at the same power and temperature; start with a small negative all-core value, then per core. Instability often shows at idle or light single-core load, not under full load: validate each core with CoreCycler (https://github.com/sp00n/CoreCycler) for hours, plus normal use for some days. Ryzen 7 5800X3D: Curve Optimizer is locked on most boards; Ryzen 7000/9000 X3D support it, and the 9000 X3D parts also PBO overclocking. On dual-CCD X3D parts (7950X3D, 7900X3D, 9950X3D, 9900X3D) keep the AMD chipset driver, Game Mode and Game Bar: they steer games to the V-Cache cores.
- **Memory ratios.** Zen 2/3 (DDR4): FCLK equal to MCLK (1:1) up to the CPU's stable fabric clock, often 1800–1900 MHz (DDR4-3600/3800); above it the 1:2 mode costs latency, so a higher kit speed can be slower. Zen 4/5 (DDR5): UCLK = MCLK (1:1, "UCLK DIV1") and FCLK around 2000–2100 MHz, independent of memory speed; DDR5-6000 to 6400 1:1 is the common target, depending on the memory controller.
- **CPPC and Preferred Cores** on; **Global C-states** on (turning them off raises idle power and can cost boost); **Power Supply Idle Control** "Typical current idle" only for idle reboots or freezes.
- **Eco Mode / lower PPT** on hot or small systems: often the same game performance with much lower temperatures.

Intel Core:
- **Intel Default Settings** profile (or the board's equivalent) instead of unlimited power limits on 13th/14th gen; within those limits an undervolt through AC load line or a negative offset where the board allows it, validated like Curve Optimizer. Some boards block undervolting (Plundervolt protection) unless an option is enabled.
- **Core Ultra 200S:** the "200S Boost" option where the BIOS offers it raises memory and fabric speeds within Intel's warranty.
- **Gear mode:** DDR5 runs in Gear 2; on DDR4 boards Gear 1 up to the controller's limit (often 3600–4000) has lower latency than Gear 2 at a higher speed.
- Keep Hyper-Threading, E-cores and Speed Shift on unless a measured case says otherwise: the Windows scheduler and Thread Director rely on them.

Platform:
- **Unused onboard devices** (second SATA controller, onboard audio when the user has a USB DAC, onboard Wi-Fi/Bluetooth, RGB controllers, serial ports): fewer drivers and interrupts, a small gain. Verify the user really does not use them.
- **Integrated GPU** off when unused, or on for Quick Sync, a second monitor or streaming encode.
- **ASPM**: on for laptops. On a desktop, turning it off is a latency hypothesis: test it with a trace, do not assume it.

### Expert (memory subtimings and voltages)

Only when the user wants it, has the time for long stability tests, and has shared ZenTimings or the equivalent:

- Tune from the kit's profile, never from a random preset: identify the memory IC first (part number lookup, or Thaiphoon Burner if the user has it). `tRFC` usually gives the largest gain and depends on the IC; then `tRRD_S/L`, `tFAW`, `tWR`, `tWTR`, `tRTP`; on Intel, `tREFI` raised far above default (it is temperature sensitive: keep the modules cool). Community references such as Buildzoid's "easy" DDR5 Hynix timings are a starting point to cite, not values to copy blindly.
- Voltages: stay within the kit's own profile and the CPU vendor's documented limits. On AM5, VSOC at or below 1.30 V (AMD's cap after the 2023 incidents; recent BIOSes enforce it). On DDR5, VDD/VDDQ above the kit's EXPO/XMP value only with a cited safe range and active cooling over the modules. If you cannot cite a safe ceiling, do not suggest raising a voltage.
- Validation: TestMem5 (https://testmem.tz.ru/) with a known config (anta777 "absolut" or 1usmus), y-cruncher (http://www.numberworld.org/y-cruncher/) VT3, OCCT (`winget install --id OCBase.OCCT.Personal -e`) memory test; MemTest86 (https://www.memtest86.com/) from USB for a final pass. Memory errors silently corrupt files: one quick pass is not stability.

## Never in a firmware checklist

- **Secure Boot and TPM** off: Windows 11 and anti-cheat (Vanguard, FACEIT) need them.
- **Virtualization (SVM/VT-x) off** while Memory Integrity/VBS, WSL, Hyper-V or Windows Sandbox are used: turning it off silently turns a security protection off. Only as part of the separate VBS choice in SKILL.md.
- Manual CPU core voltage increases, load-line changes that raise voltage, or "unlimited" power on Intel 13th/14th gen.
- Firmware flashing by you, modded BIOSes, or tools that write BIOS settings from Windows.

## Safety rules for the user

- One change at a time, then boot, test and only then the next. Several changes at once make an instability impossible to trace.
- Before the first change: save the current settings to a BIOS profile slot or USB, and photograph each page you will change. Record each original value in the session journal ([apply.md](apply.md)).
- Know the way back: the board's Clear CMOS button or jumper (manual page), and that memory training after a reset can take minutes with a black screen. Most boards also fall back after failed boots.
- A crash, a WHEA error, a blue screen or a game that suddenly crashes after a change means: revert that change.

## Verify afterwards

After each change, verify what Windows can see with a new `scan-system` and `system-compare`: memory `configuredMHz`, `firmware` (UEFI, virtualization, Secure Boot), `pcieLinks`, new WHEA or bug-check events in `reliability`. Ask again for the screenshot that shows the change (ZenTimings, GPU-Z ReBAR). Say clearly which items Windows cannot see (C-states, PBO and Curve Optimizer values, fan curves) and rely on the user's confirmation and the tools for those. Only after stability is proven, measure the effect with the same latency trace and frame capture as before.
