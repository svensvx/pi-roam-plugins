// The server keeps the questions and the switch of the tool. The tool itself runs in the session's worker.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { serveRequestTypes } from "@earendil-works/pi-roam/v1/server";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { ASK_SWITCHES, AskToolsKind, Questions } from "./contract.ts";
import { askPlugin } from "./plugin.ts";

const AskSwitches = askPlugin.thingValue(AskToolsKind, "switches", switchesValue(ASK_SWITCHES));

export default defineFacet((host, self) => {
	serveRequestTypes(self, [Questions]);
	serveToolSwitches(host, AskToolsKind, ASK_SWITCHES, AskSwitches);
});
