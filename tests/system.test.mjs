import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildAssessment } from '../skills/neurotune/scripts/assessment.mjs';
import { evidence } from '../skills/neurotune/scripts/evidence.mjs';
import { seal, sha256 } from '../skills/neurotune/scripts/io.mjs';
import { compareSystemFindings, sealSystemFindings, systemFindings } from '../skills/neurotune/scripts/system.mjs';

const cli = fileURLToPath(new URL('../skills/neurotune/scripts/cli.mjs', import.meta.url));
const collector = fileURLToPath(new URL('../skills/neurotune/scripts/Collect-System.ps1', import.meta.url));
const NOW = Date.parse('2026-11-03T12:00:00Z');
const dev = (id, name, cls, parent, extra = {}) => ({ id, name, class: cls, status: 'OK', present: true, problem: 0, parent, service: null, inf: null, driverVersion: null, driverProvider: 'Microsoft', driverDate: null, ...extra });

// Synthetic scan in the Collect-System.ps1 shape.
export function scan() {
  return {
    schemaVersion: 1, kind: 'system-scan', scannerVersion: '1', generatedAtUtc: '2026-11-03T10:00:00Z', isAdmin: true, unavailable: {},
    hardware: { os: { caption: 'Windows 11 Pro', build: '26200' }, cpus: [{ name: 'Synthetic CPU', cores: 8, logical: 16 }], gpus: [{ name: 'Synthetic GPU', driverVersion: '1.0' }],
      memory: [{ slot: 'A1', gb: 16, ratedMHz: 4800, configuredMHz: 4800, part: 'X' }], memorySlots: 4, board: { product: 'Board' }, bios: { version: 'F1', date: '2022-01-01' }, disks: [] },
    devices: [
      dev('PCI\\VEN_1\\CTRL', 'USB Controller A', 'USB', null),
      dev('USB\\ROOT_HUB30\\A', 'Root hub', 'USB', 'PCI\\VEN_1\\CTRL', { service: 'USBHUB3' }),
      dev('USB\\VID_1&PID_1\\HUB', 'Front hub', 'USB', 'USB\\ROOT_HUB30\\A', { service: 'USBHUB3' }),
      dev('USB\\VID_2&PID_2\\MOUSE', 'Gaming mouse', 'USB', 'USB\\VID_1&PID_1\\HUB'),
      dev('HID\\VID_2&PID_2\\M', 'HID-compliant mouse', 'Mouse', 'USB\\VID_2&PID_2\\MOUSE'),
      dev('USB\\VID_3&PID_3\\CAM', 'Webcam', 'Camera', 'USB\\ROOT_HUB30\\A'),
      dev('PCI\\VEN_9\\NIC', 'Ethernet', 'Net', null, { inf: 'oem5.inf', driverProvider: 'Vendor', driverDate: '2019-05-01', driverVersion: '1.0' }),
      dev('ACPI\\BROKEN', 'Broken device', 'System', null, { status: 'Error', problem: 10 }),
      dev('ACPI\\OFF', 'Disabled reader', 'SmartCardReader', null, { status: 'Error', problem: 22 }),
      { ...dev('USB\\OLD', 'Old stick', 'DiskDrive', null), present: false }
    ],
    driverStore: [
      { inf: 'oem1.inf', original: 'gpu.inf', provider: 'Vendor', class: 'Display', version: '30.0.1', date: '2025-01-01' },
      { inf: 'oem2.inf', original: 'gpu.inf', provider: 'Vendor', class: 'Display', version: '31.0.5', date: '2026-01-01' },
      { inf: 'oem5.inf', original: 'nic.inf', provider: 'Vendor', class: 'Net', version: '1.0', date: '2019-05-01' }
    ],
    interrupts: [
      { id: 'PCI\\VEN_9\\NIC', name: 'Ethernet', class: 'Net', msiCapable: true, msiEnabled: false, messageLimit: null, priority: null, policy: null, affinityMask: null },
      { id: 'PCI\\GPU', name: 'Synthetic GPU', class: 'Display', msiCapable: true, msiEnabled: true, messageLimit: 1, priority: 3, policy: 4, affinityMask: 'BAAAAAAAAAA=' }
    ],
    services: [
      { name: 'VendorUpdater', display: 'Vendor Updater', startMode: 'Auto', state: 'Running', delayed: false, path: 'C:\\Program Files\\Vendor\\up.exe', windowsPath: false },
      { name: 'WinDefend', display: 'Microsoft Defender Antivirus Service', startMode: 'Auto', state: 'Running', delayed: false, path: '"C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\4.18\\MsMpEng.exe"', windowsPath: false },
      { name: 'Spooler', display: 'Print Spooler', startMode: 'Auto', state: 'Running', delayed: false, path: 'C:\\Windows\\System32\\spoolsv.exe', windowsPath: true },
      { name: 'SysMain', display: 'SysMain', startMode: 'Disabled', state: 'Stopped', delayed: false, path: 'C:\\Windows\\system32\\svchost.exe -k LocalSystemNetworkRestricted', windowsPath: true }
    ],
    scheduledTasks: [{ path: '\\', name: 'VendorTelemetry', state: 'Ready', author: 'Vendor', microsoft: false },
      { path: '\\', name: 'Sync Task-S-1-5-21-1111111111-2222222222-3333333333-1001', state: 'Ready', author: 'GAMING-PC\\realname', microsoft: false }, { path: '\\Microsoft\\Windows\\Defrag\\', name: 'ScheduledDefrag', state: 'Ready', author: 'Microsoft', microsoft: true }],
    startup: [{ name: 'Discord', command: 'x', location: 'HKU\\S-1-5-21-1111111111-2222222222-3333333333-1001\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run', enabled: true }, { name: 'Old', command: 'y', location: 'Startup', enabled: false }],
    apps: { desktop: [{ name: 'Fortnite', publisher: 'Epic Games' }, { name: 'Vendor Suite', publisher: 'Vendor' }], store: [{ name: 'Clipchamp.Clipchamp', nonRemovable: false }, { name: 'Microsoft.VCLibs.140.00', nonRemovable: false }] },
    updates: { lastInstalled: '2026-07-01', lastSecurity: '2026-07-01', recent: [], serviceStartMode: 'Disabled', pausedUntil: '2026-12-01T00:00:00Z', noAutoUpdatePolicy: null, deferFeatureDays: null },
    privacy: { telemetryPolicy: null, telemetrySetting: 3, advertisingId: 1, tailoredExperiences: 0, backgroundAppsGlobal: null, backgroundAppsPolicy: null, suggestionsStart: 0, suggestionsSettings: 0, silentAppInstalls: 1 },
    gaming: { gameMode: 1, hags: 2 },
    riskyTweaks: { bcdTimerOverrides: ['useplatformclock'], spectreMitigationOverride: null, svcHostSplitThresholdKB: 3670016, threadDpcEnable: null, globalTimerResolutionRequests: null,
      mouseDataQueueSize: 20, keyboardDataQueueSize: 100, csrssCpuPriority: null, mpoDisabled: null, disablePagingExecutive: 0, largeSystemCache: 0, errorReportingDisabled: null, tcpAutoTuning: 'Normal' },
    network: [{ name: 'Ethernet', description: 'Vendor NIC', status: 'Up', linkSpeed: '1 Gbps', driverVersion: '1.0',
      advanced: [{ name: 'Energy Efficient Ethernet', value: 'Enabled', keyword: '*EEE' }, { name: 'Jumbo Packet', value: 'Disabled', keyword: '*JumboPacket' }] }],
    audio: [{ name: 'Speakers', status: 'OK', present: true, direction: 'output' }, { name: 'Monitor audio', status: 'OK', present: true, direction: 'output' },
      { name: 'Mic', status: 'OK', present: true, direction: 'input' }, { name: 'Old headset', status: 'Unknown', present: true, direction: 'output' }],
    games: [{ store: 'epic', name: 'Fortnite' }],
    health: { disks: [{ number: '0', name: 'Old HDD', media: 'HDD', bus: 'SATA', system: true, health: 'Healthy', countersRead: true, wear: null, powerOnHours: 31000, temperatureMax: 45, readErrorsUncorrected: 0 },
        { number: '1', name: 'Game SSD', media: 'SSD', bus: 'NVMe', system: false, health: 'Warning', countersRead: true, wear: 92, powerOnHours: 9000, temperatureMax: 70, readErrorsUncorrected: 0 }],
      volumes: [{ letter: 'C', sizeGB: 200, freeGB: 12, system: true }, { letter: 'D', sizeGB: 1000, freeGB: 600, system: false }],
      memoryTypes: ['LPDDR5'], battery: { designMWh: 50000, fullChargeMWh: 35000, cycles: 300 } },
    reliability: { days: 30, unexpectedShutdowns: 0, bugChecks: 2, firmwareThrottling: 0, wheaFatal: 0, wheaCorrected: 5, fileSystemErrors: 0, updateFailures: 0, diskErrorsByDisk: { 2: 2700 }, diskRetriesByDisk: { 1: 3 } },
    boot: { recent: [{ date: '2026-11-03T09:00:00Z', mainPathSeconds: 40, totalSeconds: 95 }], degradedBy: [{ name: 'Vendor Suite', times: 3, avgSeconds: 4.2 }] },
    security: { antivirus: [{ name: 'Microsoft Defender Antivirus', enabled: true, upToDate: true }, { name: 'Trial AV', enabled: true, upToDate: false }], partOfDomain: false, mdmEnrolled: false, pendingReboot: true }
  };
}

test('system findings flag what to review and keep defaults quiet', () => {
  const raw = scan();
  const f = systemFindings(raw, Buffer.from(JSON.stringify(raw)), NOW);
  assert.equal(f.kind, 'system-findings');
  assert.match(f.scanSha256, /^[0-9a-f]{64}$/u);
  assert.deepEqual(f.hardware.memory.notes.includes('single_memory_module_possible_single_channel'), true);
  assert.deepEqual(f.devices.withProblems.items.map(d => d.name), ['Broken device']);
  assert.deepEqual(f.devices.disabled.items.map(d => d.name), ['Disabled reader']);
  assert.equal(f.devices.notPresentByClass.DiskDrive, 1);
  assert.deepEqual(f.drivers.oldUnusedPackages.items.map(p => p.inf), ['oem1.inf']);
  assert.deepEqual(f.drivers.oldThirdPartyDrivers.items.map(d => d.name), ['Ethernet']);
  assert.deepEqual(f.interrupts.msiCapableButOff.items.map(i => i.name), ['Ethernet']);
  assert.ok(f.limitations.some(note => note.includes('msiCapableButOff') && note.includes('lineBased') && note.includes('active interrupt mode')));
  assert.deepEqual(f.interrupts.affinityOverrides.items.map(i => i.name), ['Synthetic GPU']);
  const mouse = f.inputChains.find(c => c.kind === 'Mouse');
  assert.equal(mouse.device, 'Gaming mouse'); assert.equal(mouse.hubsBetween, 2); assert.equal(mouse.controller, 'USB Controller A');
  assert.deepEqual(mouse.sharesControllerWith, ['Webcam']);
  assert.deepEqual(f.services.thirdPartyActive.items.map(s => s.name), ['VendorUpdater']);
  assert.deepEqual(f.services.windowsDisabled.items, ['SysMain']);
  // Defender runs from ProgramData: it must never sit in the third-party cleanup list.
  assert.deepEqual(f.services.microsoftActive.items, ['WinDefend']);
  assert.deepEqual(f.scheduledTasks.enabledThirdParty.items.map(t => t.author), ['Vendor', 'local-account']);
  // The summary goes to a remote model: no account SID, account name or computer name.
  assert.doesNotMatch(JSON.stringify(f), /1111111111|realname|GAMING-PC/u);
  assert.match(f.startup.enabled.items[0].location, /S-1-5-21-<user>/u);
  assert.deepEqual(f.startup.enabled.items.map(s => s.name), ['Discord']);
  assert.deepEqual(f.apps.store.items, ['Clipchamp.Clipchamp']);
  assert.deepEqual(f.updates.flags.sort(), ['no_security_update_in_45_days', 'updates_paused', 'windows_update_service_disabled']);
  assert.ok(f.privacy.flags.includes('advertising_id_on') && f.privacy.flags.includes('silent_app_installs_on') && f.privacy.flags.includes('background_apps_allowed'));
  assert.deepEqual(f.riskyTweaks.map(r => r.id).sort(), ['bcd_timer_overrides', 'mouse_queue_changed']);
  assert.deepEqual(f.network[0].reviewSettings, [{ name: 'Energy Efficient Ethernet', value: 'Enabled' }]);
  assert.deepEqual(f.audio.outputsActive, ['Speakers', 'Monitor audio']); assert.equal(f.audio.inactive, 1);
  assert.deepEqual(f.games.supportedConfigCatalogue, ['fortnite']);
  assert.ok(JSON.stringify(f).length < JSON.stringify(raw).length * 2);
});

test('active service company metadata includes Windows vendors and leaves unknown files unclassified', () => {
  const legacy = scan();
  const raw = { ...legacy, scannerVersion: '4', services: legacy.services.map(service => ({ ...service })) };
  const [updater, defender, spooler] = raw.services;
  updater.companyName = 'Synthetic Vendor';
  defender.companyName = 'Microsoft Corporation';
  spooler.companyName = 'Microsoft Windows';
  raw.services.push(
    { ...updater, name: 'DisplayContainer', path: 'C:\\Windows\\System32\\DriverStore\\Vendor\\container.exe', windowsPath: true, companyName: 'Synthetic Video' },
    { ...updater, name: 'VendorNearMicrosoft', path: 'C:\\Program Files\\Microsoft Example\\vendor.exe', companyName: 'Microsoft Example' },
    { ...updater, name: 'MissingCompany', companyName: null },
    { ...updater, name: 'BlankCompany', companyName: '  ' },
    { ...updater, name: 'StoppedVendor', startMode: 'Manual', state: 'Stopped' }
  );
  const findings = systemFindings(raw, Buffer.from(JSON.stringify(raw)), NOW);
  assert.equal(findings.services.classification, 'file-company');
  assert.deepEqual(findings.services.thirdPartyActive.items.map(s => s.name), ['VendorUpdater', 'DisplayContainer', 'VendorNearMicrosoft']);
  assert.deepEqual(findings.services.microsoftActive.items, ['WinDefend', 'Spooler']);
  const report = sealSystemFindings(raw, findings);
  assert.ok(report.facts.activeThirdPartyServices.some(s => s.name === 'DisplayContainer'));
  assert.doesNotMatch(JSON.stringify(report), /DriverStore|Synthetic Video/u);

  const comparison = compareSystemFindings(systemFindings(legacy, Buffer.from(JSON.stringify(legacy)), NOW), findings);
  assert.deepEqual(comparison.metrics.thirdPartyServicesActive, { before: 1, after: 3, change: null });
  assert.ok(comparison.notes.includes('active_service_classification_differs'));
});

test('Windows service company lookup reads local file metadata without opening command arguments', { skip: process.platform !== 'win32' }, () => {
  const script = String.raw`
$ErrorActionPreference = 'Stop'
$parseErrors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($env:NEUROTUNE_TEST_COLLECTOR, [ref]$null, [ref]$parseErrors)
if ($parseErrors) { throw ($parseErrors -join "; ") }
foreach ($name in 'Clip', 'ServiceBinaryPath', 'ServiceCompany') {
  $definition = $ast.Find({ param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $name }, $false)
  . ([scriptblock]::Create($definition.Extent.Text))
}
function RegValue($path, $name) {
  if ($path -eq 'HKLM:\SYSTEM\CurrentControlSet\Services\VendorService\Parameters' -and $name -eq 'ServiceDll') {
    '%SystemRoot%\System32\kernel32.dll'
  }
}
$cache = @{}
$quoted = ServiceBinaryPath '"C:\Program Files\Vendor\service.exe" --flag "anything.exe"' VendorService
if ($quoted -ne 'C:\Program Files\Vendor\service.exe') { throw 'Quoted service command was parsed incorrectly' }
if (ServiceBinaryPath 'C:\Program Files\Vendor\service.exe --flag' VendorService) { throw 'An ambiguous command was resolved' }
$exe = ServiceBinaryPath '%SystemRoot%\System32\svchost.exe -k LocalService' VendorService
if ($exe -ne "$env:SystemRoot\System32\kernel32.dll") { throw 'The service DLL was not selected' }
if (ServiceBinaryPath '%SystemRoot%\System32\svchost.exe -k LocalService' MissingDll) { throw 'A shared host was treated as the service binary' }
if (ServiceCompany '\\files.invalid\share\binary.exe' $cache) { throw 'A network path was resolved' }
if (ServiceCompany 'C:\binary.exe:stream.dll' $cache) { throw 'An alternate data stream was resolved' }
if ($cache.Count -ne 0) { throw 'An unsupported path was queried' }
if ((ServiceCompany $exe $cache) -ne 'Microsoft Corporation') { throw 'The local DLL company could not be read' }
if ($cache.Count -ne 1 -or (ServiceCompany ($exe.ToLowerInvariant()) $cache) -ne 'Microsoft Corporation') { throw 'The company lookup was not cached' }
`;
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    env: { ...process.env, NEUROTUNE_TEST_COLLECTOR: collector }, encoding: 'utf8', timeout: 15_000
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
});

test('system findings bound scan settings and discard unknown keys and invalid types', () => {
  const raw = scan();
  const large = 'x'.repeat(10_000);
  raw.hardware.os = { caption: large, version: { toString: large }, build: '26200', lastBoot: '2026-11-02T12:00:00Z', unknown: large };
  raw.hardware.board = { manufacturer: 'S-1-5-21-111-222-333-1001', product: large, unknown: large };
  raw.gaming = { activePowerPlan: large, powerPlans: [{ name: large }, ...Array(25).fill(large)],
    gameMode: 1, gameDvr: '0', hvciRunning: false, mouseAcceleration: '1', unknown: large };
  raw.privacy = { diagTrackService: large, advertisingId: 1, telemetrySetting: '3', unknown: large };
  const { hardware, gaming, privacy, health } = systemFindings(raw, Buffer.from(JSON.stringify(raw)), NOW);
  assert.deepEqual(hardware.os, { caption: large.slice(0, 128), version: null, build: '26200', lastBoot: raw.hardware.os.lastBoot });
  assert.deepEqual(hardware.board, { manufacturer: 'S-1-5-21-<user>', product: large.slice(0, 64) });
  assert.equal(health.uptimeDays, 1);
  assert.deepEqual(gaming, { activePowerPlan: large.slice(0, 200), powerPlans: Array(20).fill(large.slice(0, 200)),
    gameMode: 1, gameDvr: null, appCapture: null, hags: null, vbsStatus: null, hvciRunning: false, mouseAcceleration: '1', visualEffects: null });
  assert.deepEqual(privacy.values, { telemetryPolicy: null, telemetrySetting: null, diagTrackService: large.slice(0, 16),
    advertisingId: 1, activityHistory: null, tailoredExperiences: null, backgroundAppsGlobal: null,
    backgroundAppsPolicy: null, suggestionsStart: null, suggestionsSettings: null, silentAppInstalls: null });
  assert.ok(privacy.flags.includes('advertising_id_on'));
});

test('system findings put data at risk first and read health, stability and security', () => {
  const raw = scan();
  raw.apps.desktop.push({ name: 'CCleaner', publisher: 'Piriform' });
  const f = systemFindings(raw, Buffer.from(JSON.stringify(raw)), NOW);
  assert.deepEqual(f.attention.map(a => a.id), ['disk_not_healthy', 'ssd_wear_90_percent', 'windows_on_hdd', 'system_drive_almost_full', 'two_antivirus_active',
    'bug_checks', 'disk_retried_reads', 'antivirus_out_of_date', 'restart_pending', 'optimizer_suites_installed', 'battery_below_80_percent', 'disk_errors_logged_disconnected_disk']);
  assert.deepEqual(f.reliability.diskEvents.retries, [{ disk: 'Game SSD', number: '1', count: 3 }]);
  assert.equal(f.health.battery.healthPercent, 70);
  assert.ok(f.hardware.memory.notes.includes('lpddr_memory_is_soldered'));
  assert.equal(f.health.volumes[0].freePercent, 6);
  assert.deepEqual(f.apps.optimizerSuites, ['CCleaner']);
  assert.equal(f.boot.degradedBy[0].name, 'Vendor Suite');
  // Corrected hardware errors alone are normal: counted, never flagged.
  assert.equal(f.reliability.wheaCorrected, 5);
  const win10 = { ...scan(), hardware: { ...scan().hardware, os: { build: '19045', lastBoot: '2026-10-01T00:00:00Z' } }, security: { partOfDomain: true } };
  const ids = systemFindings(win10, Buffer.from('{}'), NOW).attention.map(a => a.id);
  assert.ok(ids.includes('windows_10_end_of_support') && ids.includes('no_restart_in_7_days') && ids.includes('managed_pc'));
});

test('system findings read firmware mode and PCIe links without overclaiming', () => {
  const raw = { ...scan(), health: undefined, reliability: undefined, security: undefined, boot: undefined,
    firmware: { cpuManufacturer: 'AuthenticAMD', firmwareType: 'Legacy', secureBoot: null, virtualizationFirmwareEnabled: true,
      pcieLinks: [{ name: 'Synthetic GPU', class: 'Display', gen: 4, width: 8, maxGen: 4, maxWidth: 16 }, { name: 'NVMe', class: 'SCSIAdapter', gen: 3, width: 4, maxGen: 4, maxWidth: 4 }] } };
  const f = systemFindings(raw, Buffer.from('{}'), NOW);
  assert.deepEqual(f.attention.map(a => `${a.id}:${a.severity}`), ['pcie_lanes_below_max:medium', 'legacy_bios_boot:medium', 'pcie_gen_below_max:info']);
  assert.equal(f.firmware.secureBoot, null);
  assert.equal(f.firmware.pcieLinks[0].maxWidth, 16);
});

test('system compare describes what changed between two scans', () => {
  const before = scan(), after = scan();
  after.generatedAtUtc = '2026-11-04T10:00:00Z';
  after.startup[0].enabled = false;
  after.health.volumes[0].freeGB = 50;
  after.security.antivirus.pop(); after.security.pendingReboot = false;
  after.boot.recent[0].totalSeconds = 60;
  const c = compareSystemFindings(systemFindings(before, Buffer.from('a'), NOW), systemFindings(after, Buffer.from('b'), NOW));
  assert.equal(c.kind, 'system-comparison');
  assert.deepEqual(c.metrics.startupEnabled, { before: 1, after: 0, change: -1 });
  assert.deepEqual(c.metrics.latestBootSeconds, { before: 95, after: 60, change: -35 });
  assert.deepEqual(c.attentionResolved.sort(), ['antivirus_out_of_date', 'restart_pending', 'system_drive_almost_full', 'two_antivirus_active']);
  assert.deepEqual(c.attentionNew, []);
  assert.deepEqual(c.notes, []);
  assert.deepEqual(compareSystemFindings(systemFindings(after, Buffer.from('b'), NOW), systemFindings(before, Buffer.from('a'), NOW)).notes, ['after_scan_is_not_newer_than_before_scan']);
});

test('system findings prefer a full game title over the shared short name', () => {
  const titles = [
    ['Call of Duty: Modern Warfare 4', 'cod-mw4'],
    ['Call of Duty: Black Ops 7', 'cod-bo7'],
  ];
  for (const [name, id] of titles) {
    const raw = { schemaVersion: 1, kind: 'system-scan', games: [{ name }] };
    assert.deepEqual(systemFindings(raw, Buffer.from(JSON.stringify(raw)), NOW).games.supportedConfigCatalogue, [id]);
  }
});

test('system findings reject other JSON and survive missing sections', () => {
  assert.throws(() => systemFindings({ kind: 'inventory' }, Buffer.from('{}')), /system scan/);
  const minimal = { schemaVersion: 1, kind: 'system-scan', isAdmin: false, unavailable: { driverStore: 'needs administrator rights' } };
  const f = systemFindings(minimal, Buffer.from(JSON.stringify(minimal)), NOW);
  assert.deepEqual(f.unavailableSections, ['driverStore']);
  assert.equal(f.devices.total, 0);
  // Sections that were not read give "unknown", never a finding to fix.
  assert.deepEqual(f.updates.flags, ['security_update_date_unknown']);
  assert.deepEqual(f.privacy.flags, []);
});

test('system-findings CLI reads a scan file and returns findings only', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'neurotune-test-'));
  try {
    const file = path.join(dir, 'scan.json');
    await writeFile(file, '\uFEFF' + JSON.stringify(scan()));
    const result = spawnSync(process.execPath, [cli, 'system-findings', '--input', file], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout);
    assert.equal(JSON.parse(result.stdout).data.kind, 'system-findings');
    const help = JSON.parse(spawnSync(process.execPath, [cli, 'help'], { encoding: 'utf8' }).stdout).data.usage.join('\n');
    for (const command of ['scan-system', 'system-findings', 'system-compare', 'measure-latency', 'latencymon']) assert.match(help, new RegExp(command));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('a scan alone supplies citable evidence for assessment and proposal review', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'neurotune-test-'));
  const run = (command, ...args) => {
    const result = spawnSync(process.execPath, [cli, command, ...args], { cwd: dir, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout || result.stderr);
    return JSON.parse(result.stdout).data;
  };
  const save = (name, data) => writeFile(path.join(dir, name), JSON.stringify(data));
  try {
    const raw = scan();
    raw.startup[0].command = 'C:\\Users\\SyntheticUser\\startup.exe';
    const bytes = '\uFEFF' + JSON.stringify(raw);
    await writeFile(path.join(dir, 'scan.json'), bytes);
    const receipt = run('system-findings', '--input', 'scan.json', '--out', 'system.json');
    assert.deepEqual(receipt, { schemaVersion: 1, kind: 'system-evidence-receipt', saved: true, reportId: receipt.reportId, sharedFacts: false });
    const saved = await readFile(path.join(dir, 'system.json'), 'utf8');
    const report = JSON.parse(saved);
    assert.equal(report.scanSha256, sha256(bytes));
    assert.equal(report.id, receipt.reportId);
    assert.doesNotMatch(saved, /SyntheticUser|up\.exe|S-1-5-21|command|location|GAMING-PC/u);
    assert.deepEqual(report.facts.enabledStartupItems, [{ name: 'Discord' }]);
    assert.deepEqual(report.facts.activeThirdPartyServices, [{ name: 'VendorUpdater', startMode: 'Auto', state: 'Running' }]);
    assert.deepEqual(report.facts.storeApps, [{ name: 'Clipchamp.Clipchamp' }]);
    assert.equal(report.facts.advertisingId, 1);
    assert.equal(run('system-findings', '--input', 'scan.json', '--out', 'another.json').reportId, report.id);
    const duplicate = spawnSync(process.execPath, [cli, 'system-findings', '--input', 'scan.json', '--out', 'system.json'], { cwd: dir, encoding: 'utf8' });
    assert.equal(duplicate.status, 1);
    assert.equal(JSON.parse(duplicate.stdout).error.code, 'output_exists');

    const evidenceIds = [`${report.id}:enabledStartupItems`];
    assert.deepEqual(run('evidence', '--input', 'system.json').facts.find(fact => fact.id === evidenceIds[0]),
      { id: evidenceIds[0], value: report.facts.enabledStartupItems });
    const intake = { schemaVersion: 1, goal: 'stutter', workload: 'Synthetic game scene', symptoms: 'Pauses after launch', answers: [],
      hypotheses: [{ id: 'startup', claim: 'A startup app may compete for resources.', evidenceIds, uncertainty: 'The scan does not measure usage.',
        nextMeasurement: 'Compare the same workload with the app closed.', risk: 'low', rollback: 'Restore the original startup setting.' }] };
    await save('intake.json', intake);
    const assessment = run('assess', '--input', 'intake.json', '--evidence', 'system.json', '--out', 'assessment.json');
    const { coverage } = JSON.parse(await readFile(path.join(dir, 'assessment.json'), 'utf8'));
    assert.ok(!coverage.gaps.includes('apps_and_services_not_collected') && !coverage.gaps.includes('store_apps_not_collected'));
    assert.ok(coverage.gaps.includes('app_and_service_usage_not_confirmed') && coverage.gaps.includes('app_service_dependencies_incomplete'));
    await save('proposal.json', { schemaVersion: 1, assessmentId: assessment.reportId, steps: [{
      id: 'test-startup', title: 'Review synthetic startup setting', category: 'app', hypothesisId: 'startup', evidenceIds,
      target: 'Synthetic startup setting', expectedState: 'Enabled', proposedChange: 'Temporarily disable startup', risk: 'low',
      requiresRestart: false, dependsOn: [], backup: { method: 'Record the original setting', verified: false },
      recovery: { mode: 'automatic', description: 'Restore the original setting' },
      verification: { method: 'Read back the setting and repeat the workload', successCriteria: 'Setting and measurements match the experiment' }
    }] });
    const review = run('proposal-check', '--input', 'proposal.json', '--assessment', 'assessment.json', '--evidence', 'system.json', '--select', 'all');
    assert.deepEqual(review.selectedStepIds, ['test-startup']);
    assert.equal(review.approvalGranted, false);
    assert.equal(review.executable, false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('sealed scan evidence preserves partial coverage and rejects tampering or extra data', () => {
  const raw = scan();
  raw.unavailable = { services: 'unavailable', privacy: 'unavailable' };
  raw.apps = { desktop: [] };
  const report = sealSystemFindings(raw, systemFindings(raw, Buffer.from(JSON.stringify(raw)), NOW));
  assert.deepEqual(report.facts.desktopApps, []);
  for (const key of ['activeThirdPartyServices', 'storeApps', 'advertisingId']) assert.equal(report.facts[key], null);
  const intake = { schemaVersion: 1, goal: 'stutter', workload: 'Synthetic game scene', symptoms: 'Pauses after launch', answers: [], hypotheses: [] };
  const assessment = buildAssessment(intake, [report]);
  assert.ok(!assessment.coverage.gaps.includes('desktop_apps_not_collected'));
  assert.ok(assessment.coverage.gaps.includes('store_apps_not_collected') && assessment.coverage.gaps.includes('services_not_collected'));
  assert.ok(assessment.coverage.unavailableFactIds.includes(`${report.id}:activeThirdPartyServices`));
  intake.hypotheses.push({ id: 'services', claim: 'Unavailable services', evidenceIds: [`${report.id}:activeThirdPartyServices`],
    uncertainty: 'Service observations are unavailable.', nextMeasurement: 'Collect services.', risk: 'low', rollback: 'No change.' });
  assert.throws(() => buildAssessment(intake, [report]), /Unavailable evidence alone/u);
  assert.throws(() => evidence({ ...report, scanSha256: 'a'.repeat(64) }), /integrity check/u);
  const { id, ...payload } = report;
  assert.throws(() => evidence(seal({ ...payload, facts: { ...report.facts, enabledStartupItems: [{ name: 'Discord', command: 'secret' }] } })), /unexpected fields/u);
});
