// The tools in a session's worker. The nearest web tools thing decides which tools the agent gets, and a tool without its
// API key is left out: an agent would only call it in vain.
//
// The tools are direct: the model calls them by their short names, and scripts can call them too. The harness's
// `switchedTools` does not fit, because it takes only tools behind code mode with a name under the kind.

import { defineFacet, withTicks } from "@earendil-works/pi-roam/v1";
import { MANAGE } from "@earendil-works/pi-roam/v1/harness";
import {
	againAll,
	againWhen,
	managedPart,
	switchesTools,
	thingHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { WEB_SWITCHES, WebToolsKind } from "./contract.ts";
import { webFetch, webSearch } from "./deepseek.ts";
import { exaContents, exaSearch } from "./exa.ts";
import { type Api, hasKey } from "./keys.ts";

const TOOLS = [webSearch, webFetch, exaSearch, exaContents];
const APIS: readonly Api[] = ["deepseek", "exa"];
const apiOf = (tool: string): Api => (tool.startsWith("exa_") ? "exa" : "deepseek");

export default defineFacet((_host, self) => {
	// The keys are looked up once, when the worker starts. `ready` lets the first message wait for them.
	let found: readonly Api[] | undefined;
	const waiting = new Set<() => void>();
	const lookedUp = Promise.all(APIS.map(hasKey)).then((has) => {
		found = APIS.filter((_api, index) => has[index]);
		for (const refresh of waiting) refresh();
	});

	thingHarness(self, WebToolsKind, (things) => {
		const nearest = things.at(-1);
		const use = nearest === undefined ? undefined : withTicks(nearest.ref, "use");
		if (use === undefined) return {};
		const off = use.disabled.value;
		// A changed switch gives the part again, so the next request has the right tools. So do the keys, once.
		const switched = againWhen([use.disabled], (now) =>
			[...WEB_SWITCHES, MANAGE].filter((name) => now.some((each) => each === name)).join(","),
		);
		const keysCame = (refresh: () => void) => {
			if (found === undefined) waiting.add(refresh);
			return () => {
				waiting.delete(refresh);
			};
		};
		return {
			tools: TOOLS.filter(({ name }) => found?.includes(apiOf(name)) && !off.some((each) => each === name)),
			...managedPart(off),
			again: againAll(switched, keysCame),
			ready: () => lookedUp,
		};
	});
	switchesTools(self, WebToolsKind, {
		description:
			"Web tools: which of web_search, web_fetch, exa_search and exa_contents the agents at and below their place get. " +
			"The first two are there only with a DeepSeek key on Pi's machine, the last two only with an Exa key: the doc `svx.web` says how a person adds one.",
		names: WEB_SWITCHES,
		seed: "Web",
	});
});
