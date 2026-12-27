// The server keeps the switches of each web tools thing. The tools themselves run in the session's worker.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { WEB_SWITCHES, WebToolsKind } from "./contract.ts";
import { webPlugin } from "./plugin.ts";

const WebSwitches = webPlugin.thingValue(WebToolsKind, "switches", switchesValue(WEB_SWITCHES));

export default defineFacet((host) => {
	serveToolSwitches(host, WebToolsKind, WEB_SWITCHES, WebSwitches);
});
