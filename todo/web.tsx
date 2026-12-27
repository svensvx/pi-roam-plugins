// The page: the card of a plan in the chat, the words of a call in the steps view, and the switch in Settings.

import { defineFacet, type MessageData, Translations } from "@earendil-works/pi-roam/v1";
import { CheckRow, pageHold, TaskAltIcon } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { type ToolCall, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { PlanCard, startedBy, writtenBy } from "./card.tsx";
import { TODO_SWITCHES, TodoToolsKind } from "./contract.ts";
import { HideEmptyLines } from "./empty-lines.ts";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	toolCard(self, "todo_write" satisfies (typeof TODO_SWITCHES)[number], {
		describe: () => ({ kind: "edit", verb: messages.message("updated") }),
		running: () => ({ kind: "edit", verb: messages.message("updating") }),
		description: stepInProgress,
		input: () => null,
		// The card says it all, so the line of a run ("Ran 4 commands") does not count these calls. Pi Roam leaves out a part
		// without words, but its type does not say so.
		summary: () => undefined as unknown as { message: MessageData; count: number },
		// Only the call that started a plan has a card. Each later call changes that card.
		hasResult: (call) => startedBy(call) !== undefined,
		result: PlanCard,
	});
	pageHold(self, HideEmptyLines);
	switchesPage(self, TodoToolsKind, {
		makeRow: CheckRow,
		title: messages.message("kindTitle"),
		icon: TaskAltIcon,
		switches: TODO_SWITCHES,
		note: messages.message("toolsNote"),
		hiddenLine: messages.message("toolsHidden"),
		labels: { todo_write: { label: messages.message("todoTool") } },
	});
});

/** The step that a call set to "in progress". */
function stepInProgress(call: ToolCall): string | undefined {
	return writtenBy(call)?.todos.find(({ status }) => status === "in_progress")?.content;
}
