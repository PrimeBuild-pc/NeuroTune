import { exactKeys, requireInput, seal, sha256, text as validText, verifySeal } from './io.mjs';
import { gameConfigReferences } from './game-configs.mjs';

export const MAX_SCAN_BYTES = 32 * 1024 * 1024;
// Windows defaults for values popular "optimizer" scripts change. Absent means default unless noted.
const SVCHOST_SPLIT_DEFAULT = 3670016, INPUT_QUEUE_DEFAULT = 100;
const NETWORK_REVIEW = /^(?:\*EEE|EEE|AdvancedEEE|EEELinkAdvertisement|\*?GreenEthernet|EnableGreenEthernet|PowerSavingMode|\*InterruptModeration|ITR|\*FlowControl|ULPMode|\*SelectiveSuspend|EnablePME|\*WakeOnMagicPacket|\*WakeOnPattern|S5WakeOnLan|ReduceSpeedOnPowerDown|GigaLite|AutoPowerSaveModeEnabled)$/iu;

// "Cleaner", "booster" and driver-updater suites: they stay resident and some are flagged as potentially unwanted programs.
const OPTIMIZER = /ccleaner|advanced systemcare|iobit|driver booster|driver easy|driverpack|restoro|fortect|reimage|segurazo|bytefence|web companion|onesafe|pc accelerate|wise care|auslogics|glary utilities|avg tuneup|avast cleanup|systweak|pc helpsoft/iu;
const list = value => (Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : []);
// Task names and startup locations embed the user's account SID; the summary goes to a remote model, so it never carries one.
const str = (value, max = 256) => (value === null || value === undefined ? null : String(value).replace(/S-1-5-21(?:-\d+)+/gu, 'S-1-5-21-<user>').slice(0, max));
const text = (value, max) => (typeof value === 'string' ? str(value, max) : null);
// A task author is often "COMPUTER\user": keep vendor names, drop account names.
const author = value => (/[\\@]/u.test(value ?? '') ? 'local-account' : str(value, 128));
// Older scans used this exception for Microsoft services installed outside Windows.
const LEGACY_MICROSOFT_PATH = /^"?[a-z]:\\(?:Program Files(?: \(x86\))?|ProgramData)\\(?:Common Files\\)?(?:Microsoft|Windows Defender|WindowsApps\\Microsoft\.)/iu;
const MICROSOFT_COMPANY = /^(?:Microsoft(?: Corporation| Windows)?)$/iu;
const num = value => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const cap = (items, max) => ({ count: items.length, items: items.slice(0, max), truncated: items.length > max });
const daysSince = (iso, now) => { const t = Date.parse(iso ?? ''); return Number.isFinite(t) ? Math.floor((now - t) / 86400000) : null; };
const isMicrosoft = text => /microsoft|windows/iu.test(text ?? '');
const versionKey = v => String(v ?? '').split('.').map(part => Number(part) || 0);
const newer = (a, b) => { const x = versionKey(a), y = versionKey(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); } return false; };

/** Turns a raw Collect-System.ps1 scan into a compact, model-sized summary. Everything here is observation, not diagnosis. */
export function systemFindings(raw, bytes, now = Date.now()) {
  requireInput(raw?.schemaVersion === 1 && raw.kind === 'system-scan', 'Not a NeuroTune system scan. Create one with scan-system.');
  const hardware = raw.hardware ?? {};
  const os = hardware.os ? { caption: text(hardware.os.caption, 128), version: text(hardware.os.version, 32),
    build: num(hardware.os.build) ?? text(hardware.os.build, 16), lastBoot: text(hardware.os.lastBoot, 40) } : null;
  const board = hardware.board ? { manufacturer: text(hardware.board.manufacturer, 64), product: text(hardware.board.product, 64) } : null;
  const devices = list(raw.devices).filter(d => d && typeof d === 'object');
  const byId = new Map(devices.map(d => [String(d.id ?? '').toLowerCase(), d]));
  const present = devices.filter(d => d.present);

  // Memory: a single module or a configured speed below the rated one usually means lost bandwidth.
  const modules = list(hardware.memory);
  const memory = { totalGB: modules.reduce((s, m) => s + (num(m.gb) ?? 0), 0), modules: modules.length, slots: num(hardware.memorySlots),
    speeds: modules.map(m => ({ slot: str(m.slot, 64), gb: num(m.gb), ratedMHz: num(m.ratedMHz), configuredMHz: num(m.configuredMHz), part: str(m.part, 64) })),
    notes: [] };
  if (modules.length === 1) memory.notes.push('single_memory_module_possible_single_channel');
  if (modules.some(m => num(m.configuredMHz) && num(m.ratedMHz) && m.configuredMHz < m.ratedMHz)) memory.notes.push('memory_running_below_reported_speed');
  memory.notes.push('compare_configured_speed_with_the_kit_rated_xmp_expo_speed');

  // Input devices: walk parents to the PCI controller to see hubs and what shares the controller.
  const isHub = d => /^usbhub/iu.test(d.service ?? '');
  const chainOf = start => { const path = [start]; let cur = start;
    while (cur.parent && path.length < 16) { const parent = byId.get(String(cur.parent).toLowerCase()); if (!parent) break; path.push(parent); if (/^PCI\\/iu.test(parent.id)) break; cur = parent; }
    return path; };
  const controllerOf = d => chainOf(d).find(node => /^PCI\\/iu.test(node.id ?? '')) ?? null;
  const usbDevices = present.filter(d => /^USB\\VID_/iu.test(d.id ?? '') && !/&MI_/iu.test(d.id ?? '') && !isHub(d));
  const inputChains = present.filter(d => ['Mouse', 'Keyboard'].includes(d.class)).map(d => {
    const path = chainOf(d), controller = path.find(node => /^PCI\\/iu.test(node.id ?? ''));
    const physical = path.filter(node => /^USB\\VID_/iu.test(node.id ?? '') && !/&MI_/iu.test(node.id ?? '') && !isHub(node)).pop();
    const shared = controller ? usbDevices.filter(u => u !== physical && controllerOf(u)?.id === controller.id).map(u => str(u.name, 128)) : [];
    return { kind: d.class, device: str(physical?.name ?? d.name, 128), hubsBetween: path.filter(isHub).length, controller: str(controller?.name, 128),
      sharesControllerWith: [...new Set(shared)].slice(0, 12) };
  });

  // Driver store: per driver every older version that no device uses (removable after export).
  const store = list(raw.driverStore);
  const bound = new Set(present.map(d => String(d.inf ?? '').toLowerCase()).filter(Boolean));
  const groups = new Map();
  for (const p of store) { if (!/^oem\d+\.inf$/iu.test(p.inf ?? '')) continue;
    const key = `${String(p.original).toLowerCase()}|${String(p.provider).toLowerCase()}|${String(p.class).toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), p]); }
  const oldPackages = [];
  for (const group of groups.values()) {
    const best = group.reduce((a, b) => (newer(b.version, a.version) || (b.version === a.version && String(b.date) > String(a.date)) ? b : a));
    for (const p of group) if (p !== best && !bound.has(String(p.inf).toLowerCase()) && (newer(best.version, p.version) || String(p.date) < String(best.date)))
      oldPackages.push({ inf: str(p.inf, 32), driver: str(p.original, 128), provider: str(p.provider, 128), class: str(p.class, 64), version: str(p.version, 64), newestVersion: str(best.version, 64) });
  }
  const oldDrivers = present.filter(d => d.driverDate && !isMicrosoft(d.driverProvider) && daysSince(d.driverDate, now) > 4 * 365)
    .map(d => ({ name: str(d.name, 128), class: str(d.class, 64), provider: str(d.driverProvider, 128), version: str(d.driverVersion, 64), date: str(d.driverDate, 16) }));

  const interrupts = list(raw.interrupts);
  const services = list(raw.services), tasks = list(raw.scheduledTasks), startup = list(raw.startup);
  const classifyByCompany = Number(raw.scannerVersion) >= 4;
  const serviceClassification = classifyByCompany ? 'file-company' : 'install-path';
  const activeServices = services.filter(s => s.startMode === 'Auto' || s.state === 'Running');
  const microsoftServices = [], thirdPartyServices = [];
  for (const service of activeServices) {
    const company = text(service.companyName, 128)?.trim();
    if (classifyByCompany ? !company : service.windowsPath) continue;
    const microsoft = classifyByCompany ? MICROSOFT_COMPANY.test(company) : LEGACY_MICROSOFT_PATH.test(service.path ?? '');
    if (microsoft) microsoftServices.push(service);
    else thirdPartyServices.push({ name: str(service.name, 128), display: str(service.display, 128), startMode: str(service.startMode, 16), state: str(service.state, 16) });
  }
  // Keep the Microsoft services installed outside Windows visible within the list limit.
  microsoftServices.sort((a, b) => Number(Boolean(a.windowsPath)) - Number(Boolean(b.windowsPath)));
  const tasksEnabled = tasks.filter(t => t.state !== 'Disabled');
  const apps = raw.apps ?? {};
  const updates = raw.updates ?? {};
  const updateFlags = [];
  const securityAge = daysSince(updates.lastSecurity, now);
  if (updates.serviceStartMode === 'Disabled') updateFlags.push('windows_update_service_disabled');
  if (updates.pausedUntil) updateFlags.push('updates_paused');
  if (updates.noAutoUpdatePolicy === 1) updateFlags.push('automatic_updates_disabled_by_policy');
  // An unreadable date is not an old date: do not report a missing security update that may not be missing.
  if (securityAge === null) updateFlags.push('security_update_date_unknown');
  else if (securityAge > 45) updateFlags.push('no_security_update_in_45_days');

  const privacy = raw.privacy ?? {};
  const privacyValues = raw.privacy ? { telemetryPolicy: num(privacy.telemetryPolicy), telemetrySetting: num(privacy.telemetrySetting),
    diagTrackService: text(privacy.diagTrackService, 16), advertisingId: num(privacy.advertisingId), activityHistory: num(privacy.activityHistory),
    tailoredExperiences: num(privacy.tailoredExperiences), backgroundAppsGlobal: num(privacy.backgroundAppsGlobal),
    backgroundAppsPolicy: num(privacy.backgroundAppsPolicy), suggestionsStart: num(privacy.suggestionsStart),
    suggestionsSettings: num(privacy.suggestionsSettings), silentAppInstalls: num(privacy.silentAppInstalls) } : {};
  const privacyFlags = [];
  if (privacy.advertisingId === 1) privacyFlags.push('advertising_id_on');
  if (privacy.tailoredExperiences === 1) privacyFlags.push('tailored_experiences_on');
  if (privacy.suggestionsStart === 1 || privacy.suggestionsSettings === 1) privacyFlags.push('suggestions_on');
  if (privacy.silentAppInstalls === 1) privacyFlags.push('silent_app_installs_on');
  // Absent values mean the Windows default (allowed) only when the section itself was read.
  if (raw.privacy && privacy.backgroundAppsGlobal !== 1 && privacy.backgroundAppsPolicy !== 2) privacyFlags.push('background_apps_allowed');
  if (privacy.telemetrySetting === 3 || (privacy.telemetrySetting === null && privacy.telemetryPolicy === null)) privacyFlags.push('optional_diagnostic_data_possible');

  const g = raw.gaming;
  const gaming = g ? { activePowerPlan: text(g.activePowerPlan, 200),
    powerPlans: list(g.powerPlans).filter(plan => typeof plan === 'string').slice(0, 20).map(plan => text(plan, 200)),
    gameMode: num(g.gameMode), gameDvr: num(g.gameDvr), appCapture: num(g.appCapture), hags: num(g.hags), vbsStatus: num(g.vbsStatus),
    hvciRunning: typeof g.hvciRunning === 'boolean' ? g.hvciRunning : null,
    mouseAcceleration: num(g.mouseAcceleration) ?? text(g.mouseAcceleration, 16), visualEffects: num(g.visualEffects) } : null;

  const r = raw.riskyTweaks ?? {};
  const risky = [];
  const flag = (id, value, note) => risky.push({ id, value, note });
  if (list(r.bcdTimerOverrides).length) flag('bcd_timer_overrides', list(r.bcdTimerOverrides), 'Forced platform clock or tick settings; usually raise latency on modern CPUs.');
  if (r.spectreMitigationOverride !== null && r.spectreMitigationOverride !== undefined) flag('cpu_mitigations_overridden', r.spectreMitigationOverride, 'Security mitigations changed; restore unless deliberately chosen.');
  if (num(r.svcHostSplitThresholdKB) !== null && r.svcHostSplitThresholdKB !== SVCHOST_SPLIT_DEFAULT) flag('svchost_split_changed', r.svcHostSplitThresholdKB, 'Default is 3670016.');
  if (r.threadDpcEnable !== null && r.threadDpcEnable !== undefined) flag('threaded_dpc_changed', r.threadDpcEnable, 'Absent by default.');
  if (r.globalTimerResolutionRequests !== null && r.globalTimerResolutionRequests !== undefined) flag('global_timer_resolution_set', r.globalTimerResolutionRequests, 'Absent by default; review with measurements.');
  for (const [key, id] of [['mouseDataQueueSize', 'mouse_queue_changed'], ['keyboardDataQueueSize', 'keyboard_queue_changed']])
    if (num(r[key]) !== null && r[key] !== INPUT_QUEUE_DEFAULT) flag(id, r[key], 'Default is 100; small values can drop input.');
  if (r.csrssCpuPriority !== null && r.csrssCpuPriority !== undefined) flag('csrss_priority_changed', r.csrssCpuPriority, 'Absent by default.');
  if (r.mpoDisabled !== null && r.mpoDisabled !== undefined) flag('mpo_disabled', r.mpoDisabled, 'Multiplane overlay disabled; sometimes a deliberate flicker fix, otherwise adds latency.');
  if (r.disablePagingExecutive === 1) flag('paging_executive_disabled', 1, 'Default is 0.');
  if (r.largeSystemCache === 1) flag('large_system_cache', 1, 'Default is 0 on desktops.');
  if (r.errorReportingDisabled === 1) flag('error_reporting_disabled', 1, 'Hides crash information useful for diagnosis.');
  if (r.tcpAutoTuning && r.tcpAutoTuning !== 'Normal') flag('tcp_autotuning_changed', r.tcpAutoTuning, 'Default is Normal.');

  const audio = list(raw.audio).filter(a => a.present);
  const games = list(raw.games);
  const catalogue = gameConfigReferences('all').games;
  const names = [...games.map(g => g.name), ...list(apps.desktop).map(a => a.name)].map(n => String(n ?? '').toLowerCase());
  const short = title => title.toLowerCase().replace(/:.*$/u, '').trim();
  const matches = new Set();
  for (const name of names) {
    const fullMatches = catalogue.filter(game => name.includes(game.title.toLowerCase()));
    for (const game of fullMatches.length ? fullMatches : catalogue.filter(game => name.includes(short(game.title)))) {
      matches.add(game.id);
    }
  }
  const supportedGames = catalogue.filter(game => matches.has(game.id)).map(game => game.id);

  // Health, stability and security: each flag lands in `attention`, ordered so data at risk comes first.
  const attention = [];
  const raise = (id, severity, detail = null) => attention.push({ id, severity, detail });
  const health = raw.health ?? {};
  const disks = list(health.disks).map(d => {
    const flags = [], wear = num(d.wear);
    if (d.health && d.health !== 'Healthy') flags.push('disk_not_healthy');
    if (wear !== null && wear >= 90) flags.push('ssd_wear_90_percent'); else if (wear !== null && wear >= 70) flags.push('ssd_wear_70_percent');
    if ((num(d.readErrorsUncorrected) ?? 0) > 0) flags.push('uncorrected_read_errors');
    if ((num(d.temperatureMax) ?? 0) >= 80) flags.push('disk_reached_80c');
    if (d.system && d.media === 'HDD') flags.push('windows_on_hdd');
    if (d.system && /^(?:SD|MMC)$/iu.test(d.bus ?? '')) flags.push('windows_on_emmc');
    for (const f of flags) raise(f, /not_healthy|wear_90|read_errors/u.test(f) ? 'urgent' : /hdd|emmc/u.test(f) ? 'high' : 'medium', str(d.name, 128));
    return { name: str(d.name, 128), media: str(d.media, 16), bus: str(d.bus, 16), system: d.system === true, health: str(d.health, 32),
      wearPercent: wear, wearReported: d.countersRead === true ? wear !== null : null, powerOnHours: num(d.powerOnHours), temperatureMaxC: num(d.temperatureMax), flags };
  });
  const volumes = list(health.volumes).map(v => ({ letter: str(v.letter, 2), system: v.system === true, sizeGB: num(v.sizeGB), freeGB: num(v.freeGB),
    freePercent: num(v.sizeGB) ? Math.round(num(v.freeGB) / v.sizeGB * 100) : null }));
  for (const v of volumes.filter(v => v.freePercent !== null)) {
    if (v.freePercent < 10) raise(v.system ? 'system_drive_almost_full' : 'drive_almost_full', v.system ? 'high' : 'medium', v.letter);
    else if (v.system && v.freePercent < 20) raise('system_drive_low_space', 'medium', v.letter);
  }
  if (list(health.memoryTypes).some(t => /^LPDDR/iu.test(t))) memory.notes.push('lpddr_memory_is_soldered');
  const b = health.battery;
  const batteryPercent = b && num(b.designMWh) > 0 && num(b.fullChargeMWh) > 0 ? Math.round(b.fullChargeMWh / b.designMWh * 100) : null;
  if (batteryPercent !== null && batteryPercent < 60) raise('battery_below_60_percent', 'medium'); else if (batteryPercent !== null && batteryPercent < 80) raise('battery_below_80_percent', 'info');

  const rel = raw.reliability ?? null;
  const RELIABILITY = { fileSystemErrors: ['file_system_errors', 'urgent'], wheaFatal: ['fatal_hardware_errors', 'high'], bugChecks: ['bug_checks', 'medium'],
    unexpectedShutdowns: ['unexpected_shutdowns', 'medium'], firmwareThrottling: ['cpu_throttled_by_firmware', 'medium'], updateFailures: ['update_install_failures', 'medium'] };
  const days = num(rel?.days) ?? 30;
  if (rel) for (const [key, [id, severity]] of Object.entries(RELIABILITY)) if ((num(rel[key]) ?? 0) > 0) raise(id, severity, `${rel[key]} in ${days} days`);
  // Disk events name a disk number: errors on a disk that is not connected now (USB stick, virtual disk) are information, not data at risk here.
  const byDisk = (key, id, severity) => Object.entries(rel?.[key] && typeof rel[key] === 'object' ? rel[key] : {}).map(([n, count]) => {
    const disk = list(health.disks).find(d => String(d.number) === n);
    if ((num(count) ?? 0) > 0) raise(disk ? id : `${id}_disconnected_disk`, disk ? severity : 'info', `${disk ? str(disk.name, 128) : `disk ${str(n, 8)}`}: ${count} in ${days} days`);
    return { disk: disk ? str(disk.name, 128) : null, number: str(n, 8), count: num(count) };
  });
  const diskEvents = rel ? { errors: byDisk('diskErrorsByDisk', 'disk_errors_logged', 'urgent'), retries: byDisk('diskRetriesByDisk', 'disk_retried_reads', 'medium') } : null;

  const sec = raw.security ?? null;
  const antivirus = sec && Array.isArray(sec.antivirus) ? sec.antivirus.map(a => ({ name: str(a.name, 128), enabled: a.enabled === true, upToDate: a.upToDate === true })) : null;
  if (antivirus) {
    const on = antivirus.filter(a => a.enabled);
    if (on.length >= 2) raise('two_antivirus_active', 'high', on.map(a => a.name).join(', '));
    if (on.length === 0) raise('no_antivirus_active', 'high');
    if (on.some(a => !a.upToDate)) raise('antivirus_out_of_date', 'medium');
  }
  if (sec?.pendingReboot) raise('restart_pending', 'medium');
  const uptimeDays = daysSince(os?.lastBoot, now);
  if (uptimeDays !== null && uptimeDays >= 7) raise('no_restart_in_7_days', 'medium', `${uptimeDays} days`);
  // Windows 10 consumer support and its extended security updates have both ended.
  if (num(Number(os?.build)) && Number(os.build) < 22000) raise('windows_10_end_of_support', 'high');
  if (sec?.partOfDomain || sec?.mdmEnrolled) raise('managed_pc', 'info', sec.partOfDomain ? 'domain' : 'mdm');
  const optimizerSuites = list(apps.desktop).map(a => str(a.name, 128)).filter(n => OPTIMIZER.test(n ?? ''));
  if (optimizerSuites.length) raise('optimizer_suites_installed', 'medium', optimizerSuites.join(', '));
  const fw = raw.firmware ?? null;
  const pcieLinks = list(fw?.pcieLinks).map(l => ({ name: str(l.name, 128), class: str(l.class, 32), gen: num(l.gen), width: num(l.width), maxGen: num(l.maxGen), maxWidth: num(l.maxWidth) }));
  for (const l of pcieLinks) {
    if (l.width !== null && l.maxWidth !== null && l.width < l.maxWidth) raise('pcie_lanes_below_max', l.class === 'Display' ? 'medium' : 'info', `${l.name}: x${l.width} of x${l.maxWidth}`);
    else if (l.gen !== null && l.maxGen !== null && l.gen < l.maxGen) raise('pcie_gen_below_max', 'info', `${l.name}: Gen${l.gen} of Gen${l.maxGen} (GPUs lower it at idle: check under load)`);
  }
  if (/^legacy$/iu.test(fw?.firmwareType ?? '')) raise('legacy_bios_boot', 'medium', 'Resizable BAR needs UEFI boot without CSM');
  const SEVERITY = ['urgent', 'high', 'medium', 'info'];
  attention.sort((x, y) => SEVERITY.indexOf(x.severity) - SEVERITY.indexOf(y.severity));
  const boot = raw.boot ? { recent: list(raw.boot.recent).map(r => ({ date: str(r.date, 40), mainPathSeconds: num(r.mainPathSeconds), totalSeconds: num(r.totalSeconds) })),
    degradedBy: list(raw.boot.degradedBy).map(d => ({ name: str(d.name, 128), times: num(d.times), avgSeconds: num(d.avgSeconds) })) } : null;

  return {
    schemaVersion: 1, kind: 'system-findings', scanSha256: sha256(bytes), scannedAt: str(raw.generatedAtUtc, 40), isAdmin: raw.isAdmin === true,
    unavailableSections: Object.keys(raw.unavailable ?? {}),
    attention,
    health: { disks, volumes, battery: b ? { healthPercent: batteryPercent, cycles: num(b.cycles) } : null, uptimeDays },
    firmware: fw ? { cpuManufacturer: str(fw.cpuManufacturer, 32), firmwareType: str(fw.firmwareType, 16), secureBoot: typeof fw.secureBoot === 'boolean' ? fw.secureBoot : null,
      virtualizationFirmwareEnabled: typeof fw.virtualizationFirmwareEnabled === 'boolean' ? fw.virtualizationFirmwareEnabled : null, pcieLinks } : null,
    reliability: rel ? { ...Object.fromEntries(['days', ...Object.keys(RELIABILITY), 'wheaCorrected'].map(k => [k, num(rel[k])])), diskEvents } : null, boot, security: sec ? { antivirus, partOfDomain: sec.partOfDomain === true, mdmEnrolled: sec.mdmEnrolled === true, pendingReboot: sec.pendingReboot === true } : null,
    hardware: { os, cpus: list(hardware.cpus), gpus: list(hardware.gpus), memory, board,
      bios: { ...(hardware.bios ?? {}), ageDays: daysSince(hardware.bios?.date, now) }, disks: list(hardware.disks) },
    devices: { total: devices.length, present: present.length,
      // Problem code 22 = disabled on purpose; anything else is a device error worth explaining.
      withProblems: cap(present.filter(d => (num(d.problem) ?? 0) > 0 && d.problem !== 22).map(d => ({ name: str(d.name, 128), class: str(d.class, 64), problem: num(d.problem) })), 40),
      disabled: cap(present.filter(d => d.problem === 22).map(d => ({ name: str(d.name, 128), class: str(d.class, 64) })), 40),
      notPresentByClass: Object.fromEntries(Object.entries(devices.filter(d => !d.present).reduce((acc, d) => ({ ...acc, [d.class ?? 'unknown']: (acc[d.class ?? 'unknown'] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 20)),
      presentByClass: Object.fromEntries(Object.entries(present.reduce((acc, d) => ({ ...acc, [d.class ?? 'unknown']: (acc[d.class ?? 'unknown'] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 30)) },
    inputChains,
    drivers: { storePackages: store.length, oldUnusedPackages: cap(oldPackages, 40), oldThirdPartyDrivers: cap(oldDrivers, 25) },
    interrupts: { pciDevices: interrupts.length,
      msiCapableButOff: cap(interrupts.filter(i => i.msiCapable && !i.msiEnabled).map(i => ({ name: str(i.name, 128), class: str(i.class, 64) })), 30),
      lineBased: cap(interrupts.filter(i => !i.msiCapable).map(i => ({ name: str(i.name, 128), class: str(i.class, 64) })), 30),
      affinityOverrides: cap(interrupts.filter(i => i.affinityMask || i.policy).map(i => ({ name: str(i.name, 128), policy: num(i.policy), mask: str(i.affinityMask, 32) })), 30),
      priorityOverrides: cap(interrupts.filter(i => num(i.priority)).map(i => ({ name: str(i.name, 128), priority: num(i.priority) })), 30) },
    services: { total: services.length, running: services.filter(s => s.state === 'Running').length, classification: serviceClassification,
      thirdPartyActive: cap(thirdPartyServices, 60), microsoftActive: cap(microsoftServices.map(s => str(s.name, 128)), 40),
      windowsDisabled: cap(services.filter(s => s.windowsPath && s.startMode === 'Disabled').map(s => str(s.name, 128)), 60) },
    scheduledTasks: { total: tasks.length, enabled: tasksEnabled.length, enabledMicrosoft: tasksEnabled.filter(t => t.microsoft).length,
      enabledThirdParty: cap(tasksEnabled.filter(t => !t.microsoft).map(t => ({ path: str(t.path, 200), name: str(t.name, 128), author: author(t.author) })), 60) },
    startup: { enabled: cap(startup.filter(s => s.enabled).map(s => ({ name: str(s.name, 128), location: str(s.location, 128) })), 40), disabled: startup.filter(s => !s.enabled).length },
    apps: { desktop: cap(list(apps.desktop).map(a => ({ name: str(a.name, 128), publisher: str(a.publisher, 96), installDate: str(a.installDate, 16), sizeMB: num(a.sizeMB) })), 150),
      optimizerSuites,
      store: cap(list(apps.store).filter(a => !a.nonRemovable && !/^Microsoft\.(?:VCLibs|NET|UI\.Xaml|Services|DesktopAppInstaller|WindowsStore|StorePurchaseApp|SecHealthUI)/iu.test(a.name ?? '')).map(a => str(a.name, 128)), 100) },
    updates: { lastInstalled: str(updates.lastInstalled, 16), lastSecurity: str(updates.lastSecurity, 16), daysSinceSecurity: securityAge,
      serviceStartMode: str(updates.serviceStartMode, 16), pausedUntil: str(updates.pausedUntil, 40), flags: updateFlags },
    privacy: { values: privacyValues, flags: privacyFlags },
    gaming,
    riskyTweaks: risky,
    network: list(raw.network).map(n => ({ name: str(n.name, 128), description: str(n.description, 128), status: str(n.status, 16), linkSpeed: str(n.linkSpeed, 32),
      driverVersion: str(n.driverVersion, 64), reviewSettings: list(n.advanced).filter(a => NETWORK_REVIEW.test(a.keyword ?? '')).map(a => ({ name: str(a.name, 96), value: str(a.value, 48) })).slice(0, 20) })),
    audio: { outputsActive: audio.filter(a => a.direction === 'output' && a.status === 'OK').map(a => str(a.name, 128)),
      inputsActive: audio.filter(a => a.direction === 'input' && a.status === 'OK').map(a => str(a.name, 128)),
      inactive: audio.filter(a => a.status !== 'OK').length },
    games: { installed: games.map(g => ({ store: str(g.store, 16), name: str(g.name, 128) })).slice(0, 80), supportedConfigCatalogue: supportedGames },
    limitations: ['Observations from a local, unattested scan; names and paths are untrusted text.', 'A flag means "review with the user", not "broken" or "safe to change".',
      'msiCapableButOff means the MSI Registry key was found without MSISupported=1; lineBased means the key was not found. Neither establishes hardware support or the active interrupt mode.',
      serviceClassification === 'file-company'
        ? 'Active services are grouped by their binary company metadata. Missing company metadata leaves a service unclassified. Verify the publisher and dependencies before proposing a change.'
        : 'This older scan groups active services by install path. Rescan to identify vendor services installed under the Windows directory.',
      'Microsoft services are listed for context; keep them out of cleanup plans.',
      'Rated memory speed from WMI is often the JEDEC speed, not the kit XMP/EXPO rating.', 'Sections listed in unavailableSections were not collected (often: needs administrator rights).']
  };
}

const evidenceRows = {
  activeThirdPartyServices: { max: 60, fields: { name: 128, startMode: 16, state: 16 } },
  enabledStartupItems: { max: 40, fields: { name: 128 } },
  desktopApps: { max: 150, fields: { name: 128, publisher: 96 } },
  storeApps: { max: 100, fields: { name: 128 } }
};
const privacyFacts = ['telemetryPolicy', 'telemetrySetting', 'diagTrackService', 'advertisingId', 'activityHistory',
  'tailoredExperiences', 'backgroundAppsGlobal', 'backgroundAppsPolicy', 'suggestionsStart', 'suggestionsSettings', 'silentAppInstalls'];
const systemProvenance = 'local-system-scan-unattested';
const hasRows = value => Array.isArray(value) || typeof value?.name === 'string';

export function sealSystemFindings(raw, findings) {
  const collected = section => !findings.unavailableSections.includes(section);
  const project = (key, source, items) => {
    if (!hasRows(source)) return null;
    return items.map(row => Object.fromEntries(Object.entries(evidenceRows[key].fields).map(([field, max]) =>
      [field, validText(row[field], max) ? row[field] : null]))).filter(row => row.name !== null);
  };
  const facts = {
    activeThirdPartyServices: project('activeThirdPartyServices', collected('services') && raw.services, findings.services.thirdPartyActive.items),
    enabledStartupItems: project('enabledStartupItems', collected('startup') && raw.startup, findings.startup.enabled.items),
    desktopApps: project('desktopApps', collected('apps') && raw.apps?.desktop, findings.apps.desktop.items),
    storeApps: project('storeApps', collected('apps') && raw.apps?.store, findings.apps.store.items.map(name => ({ name })))
  };
  for (const key of privacyFacts) {
    const value = collected('privacy') ? findings.privacy.values[key] ?? null : null;
    facts[key] = key === 'diagTrackService' && !validText(value, 16) ? null : value;
  }
  return seal({ schemaVersion: 1, kind: 'system-evidence', provenance: systemProvenance, scanSha256: findings.scanSha256, facts });
}

export function validateSystemEvidence(report) {
  verifySeal(report);
  exactKeys(report, ['schemaVersion', 'kind', 'provenance', 'scanSha256', 'facts', 'id']);
  requireInput(report.kind === 'system-evidence' && report.provenance === systemProvenance &&
    typeof report.scanSha256 === 'string' && /^[a-f0-9]{64}$/u.test(report.scanSha256), 'Invalid system evidence metadata.');
  exactKeys(report.facts, [...Object.keys(evidenceRows), ...privacyFacts]);
  for (const [key, { max, fields }] of Object.entries(evidenceRows)) {
    const rows = report.facts[key];
    if (rows === null) continue;
    requireInput(Array.isArray(rows) && rows.length <= max, 'Invalid system evidence rows.');
    for (const row of rows) {
      exactKeys(row, Object.keys(fields));
      requireInput(Object.entries(fields).every(([field, limit]) =>
        (field !== 'name' && row[field] === null) || validText(row[field], limit)), 'Invalid system evidence row.');
    }
  }
  for (const key of privacyFacts) {
    const value = report.facts[key];
    requireInput(value === null || (key === 'diagTrackService' ? validText(value, 16) : Number.isFinite(value)), 'Invalid system privacy value.');
  }
  return report;
}

/** Descriptive before/after of two scans of the same PC (for example before the plan and after the restart). Not a performance measurement. */
export function compareSystemFindings(before, after) {
  const metrics = f => ({ startupEnabled: f.startup.enabled.count, thirdPartyServicesActive: f.services.thirdPartyActive.count,
    thirdPartyTasksEnabled: f.scheduledTasks.enabledThirdParty.count, devicesWithProblems: f.devices.withProblems.count, msiCapableButOff: f.interrupts.msiCapableButOff.count,
    riskyTweaks: f.riskyTweaks.length, systemDriveFreeGB: f.health.volumes.find(v => v.system)?.freeGB ?? null,
    latestBootSeconds: f.boot?.recent[0]?.totalSeconds ?? null, attentionItems: f.attention.length });
  const b = metrics(before), a = metrics(after);
  const ids = f => new Set(f.attention.map(x => x.id));
  const bi = ids(before), ai = ids(after);
  const notes = [];
  if (!(Date.parse(after.scannedAt ?? '') > Date.parse(before.scannedAt ?? ''))) notes.push('after_scan_is_not_newer_than_before_scan');
  if (before.isAdmin !== after.isAdmin) notes.push('elevation_differs_admin_only_sections_not_comparable');
  const classificationChanged = before.services.classification !== after.services.classification;
  if (classificationChanged) notes.push('active_service_classification_differs');
  return { schemaVersion: 1, kind: 'system-comparison',
    before: { scanSha256: before.scanSha256, scannedAt: before.scannedAt }, after: { scanSha256: after.scanSha256, scannedAt: after.scannedAt },
    metrics: Object.fromEntries(Object.keys(b).map(k => {
      const comparable = b[k] !== null && a[k] !== null && !(k === 'thirdPartyServicesActive' && classificationChanged);
      return [k, { before: b[k], after: a[k], change: comparable ? Math.round((a[k] - b[k]) * 10) / 10 : null }];
    })),
    attentionResolved: [...bi].filter(x => !ai.has(x)), attentionNew: [...ai].filter(x => !bi.has(x)), notes,
    limitations: ['Counts and settings read from Windows, not measured performance: re-measure latency or frame times for that.',
      'latestBootSeconds is the most recent boot Windows recorded (administrator scans only); one boot is noisy.',
      'A change that is missing here after a restart did not reach Windows, whatever the apply step read back at the time.'] };
}
