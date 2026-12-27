// The web tools kind: one switch for each tool, on by default. The plugin seeds one thing in Pi, so every session has
// the tools. A place can turn a tool off in its Settings, under "Agent tools".

import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { webPlugin } from "./plugin.ts";

export { messages } from "./messages.ts";

/**
 * The tools, in the order that Settings shows them. The list is part of the stored switches: a change needs the kind's
 * next version (`Kind.evolve`) and a `migrate` for the value. See `docs/harness.md` of pi-roam.
 */
export const WEB_SWITCHES = ["web_search", "web_fetch", "exa_search", "exa_contents"] as const;

/** The name of one of the tools. */
export type WebTool = (typeof WEB_SWITCHES)[number];

export const WebToolsKind = webPlugin.thing("tools", toolSwitches(WEB_SWITCHES, "Web"));
