// The server keeps the switch of the tool. The lists are in the store of each session, on its worker.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { TODO_SWITCHES, TodoToolsKind } from "./contract.ts";
import { todoPlugin } from "./plugin.ts";

const TodoSwitches = todoPlugin.thingValue(TodoToolsKind, "switches", switchesValue(TODO_SWITCHES));

export default defineFacet((host) => {
	serveToolSwitches(host, TodoToolsKind, TODO_SWITCHES, TodoSwitches);
});
