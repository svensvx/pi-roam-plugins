// The tool in a session's worker, and the plans for the page. The nearest to-do thing decides if the agent gets the tool.

import { defineFacet, withTicks } from "@earendil-works/pi-roam/v1";
import { MANAGE } from "@earendil-works/pi-roam/v1/harness";
import { againWhen, managedPart, switchesTools, thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { TODO_SWITCHES, TodoToolsKind } from "./contract.ts";
import { servePlans } from "./store.ts";
import { recall, todoWrite } from "./tool.ts";

export default defineFacet((host, self) => {
	servePlans(host);
	thingHarness(self, TodoToolsKind, (things) => {
		const nearest = things.at(-1);
		const use = nearest === undefined ? undefined : withTicks(nearest.ref, "use");
		if (use === undefined) return {};
		const off = use.disabled.value;
		return {
			...(off.includes("todo_write") ? {} : { tools: [todoWrite], hooks: [recall] }),
			...managedPart(off),
			// A changed switch gives the part again, so the next request has the right tools.
			again: againWhen([use.disabled], (now) =>
				([...TODO_SWITCHES, MANAGE] as const).filter((name) => now.includes(name)).join(","),
			),
		};
	});
	switchesTools(self, TodoToolsKind, {
		description: "To-do list: whether the agents at and below their place get todo_write.",
		names: TODO_SWITCHES,
		seed: "To-do list",
	});
});
