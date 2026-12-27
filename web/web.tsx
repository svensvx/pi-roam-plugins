// The Settings page of the web tools: one row for each tool.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CheckRow, PublicIcon } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { WEB_SWITCHES, WebToolsKind } from "./contract.ts";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	switchesPage(self, WebToolsKind, {
		makeRow: CheckRow,
		title: messages.message("kindTitle"),
		icon: PublicIcon,
		switches: WEB_SWITCHES,
		note: messages.message("toolsNote"),
		hiddenLine: messages.message("toolsHidden"),
		labels: {
			web_search: { label: messages.message("webSearch"), line: messages.message("deepseekLine") },
			web_fetch: { label: messages.message("webFetch"), line: messages.message("deepseekLine") },
			exa_search: { label: messages.message("exaSearch"), line: messages.message("exaLine") },
			exa_contents: { label: messages.message("exaContents"), line: messages.message("exaLine") },
		},
	});
});
