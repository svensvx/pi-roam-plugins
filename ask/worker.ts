// The tool in a session's worker. The nearest questions thing decides if the agent gets it.

import { defineFacet, withTicks } from "@earendil-works/pi-roam/v1";
import { MANAGE } from "@earendil-works/pi-roam/v1/harness";
import { againWhen, managedPart, switchesTools, thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { ASK_SWITCHES, AskToolsKind } from "./contract.ts";
import { askUserQuestion } from "./tool.ts";

export default defineFacet((_host, self) => {
	thingHarness(self, AskToolsKind, (things) => {
		const nearest = things.at(-1);
		const use = nearest === undefined ? undefined : withTicks(nearest.ref, "use");
		if (use === undefined) return {};
		const off = use.disabled.value;
		return {
			tools: off.includes("ask_user_question") ? [] : [askUserQuestion],
			...managedPart(off),
			// A changed switch gives the part again, so the next request has the right tools.
			again: againWhen([use.disabled], (now) =>
				([...ASK_SWITCHES, MANAGE] as const).filter((name) => now.includes(name)).join(","),
			),
		};
	});
	switchesTools(self, AskToolsKind, {
		description: "Questions: whether the agents at and below their place get ask_user_question.",
		names: ASK_SWITCHES,
		seed: "Questions",
	});
});
