// The card's form, and the Settings page with the switch of the tool.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { ChatBubbleIcon, CheckRow, requestForm } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { ASK_SWITCHES, AskToolsKind, Questions } from "./contract.ts";
import { QuestionsForm } from "./form.tsx";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	requestForm(self, Questions, QuestionsForm, { icon: ChatBubbleIcon, keepDraft: true });
	switchesPage(self, AskToolsKind, {
		makeRow: CheckRow,
		title: messages.message("kindTitle"),
		icon: ChatBubbleIcon,
		switches: ASK_SWITCHES,
		note: messages.message("toolsNote"),
		hiddenLine: messages.message("toolsHidden"),
		labels: { ask_user_question: { label: messages.message("askTool") } },
	});
});
