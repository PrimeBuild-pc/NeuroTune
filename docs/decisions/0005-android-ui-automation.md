# ADR 0005: Keep Android UI automation outside NeuroTune

Status: accepted (2026-12-11).

## Evaluation

[Issue #45](https://github.com/PrimeBuild-pc/NeuroTune/issues/45) proposed Artemis for settings visible only in vendor menus and for visual checks after a change. The evaluation reviewed the [upstream README](https://github.com/google/artemis/blob/351ca8422f7b5b54e80a9c1ce03a222e02415b6b/README.md), [MCP tools](https://github.com/google/artemis/blob/351ca8422f7b5b54e80a9c1ce03a222e02415b6b/mcp_server/README.md) and [model routing](https://github.com/google/artemis/blob/351ca8422f7b5b54e80a9c1ce03a222e02415b6b/config/artemis.jsonc) at the same upstream revision.

| Need | Plain ADB baseline | Artemis capability from upstream review |
|---|---|---|
| Verify a setting or package state | Direct read-back through Android commands. On an Android 15 (API 35) emulator, two enabled-package inventories matched and the default launcher role resolved. A test app's `RUN_ANY_IN_BACKGROUND` mode changed to `ignore` and was restored to `default`, with both values read back. | UI observations can corroborate an on-screen label or state. A reported successful task gives no guarantee that the exact original Android value was saved or restored. |
| Inspect a settings screen | Opened stock Settings on the emulator and read its accessibility hierarchy with `uiautomator dump`. | Screenshot and hierarchy capture, OCR and model-based UI navigation may help with custom controls or vendor menus. This was an upstream source review with an ADB emulator baseline. Artemis, One UI and HyperOS were outside the live trial. |

Task execution introduces a separate runtime and model configuration. Screenshots, UI text and logs can contain private information, and a vision request could reach a provider outside the current harness. The first task can install and enable an accessibility helper on the device unless automatic installation is disabled. Any future trial needs separate consent for the exact data and destination, and separate confirmation and a verified removal path before enabling or installing the helper.

## Decision

Keep ADB for reads, reversible changes and verification. For a setting visible only in a vendor screen, ask the user to verify the displayed state. Keep Artemis outside the skill, its dependencies and its tool configuration.

Reconsider an optional, user-installed observation tool when a Samsung or Xiaomi trial identifies a concrete setting that ordinary ADB and user verification cannot cover. Compare it with plain ADB on a disposable emulator before any integration. A UI write would require a separately reviewed plan, a saved original value, independent read-back and a demonstrated restore for that exact setting under [ADR 0002](0002-agent-applied-changes.md).
