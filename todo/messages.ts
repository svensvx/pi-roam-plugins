// The texts that people see: the steps view, screen readers, and Settings.

import { todoPlugin } from "./plugin.ts";

export const messages = todoPlugin.messages({
	en: {
		updated: "Updated the to-do list",
		updating: "Updating the to-do list",
		pending: "Open",
		in_progress: "In progress",
		completed: "Done",
		kindTitle: "To-do list",
		toolsNote:
			"For longer work, agents keep a list of their steps. It is a card in the chat that changes as they work.",
		toolsHidden: "Disabled here: agents here and below keep no list.",
		todoTool: "Keep a to-do list",
	},
	de: {
		updated: "To-do-Liste aktualisiert",
		updating: "Aktualisiert die To-do-Liste",
		pending: "Offen",
		in_progress: "In Arbeit",
		completed: "Erledigt",
		kindTitle: "To-do-Liste",
		toolsNote:
			"Bei längerer Arbeit führen Agenten eine Liste ihrer Schritte. Sie steht als Karte im Chat und ändert sich mit der Arbeit.",
		toolsHidden: "Hier deaktiviert: Agenten hier und darunter führen keine Liste.",
		todoTool: "To-do-Liste führen",
	},
});
