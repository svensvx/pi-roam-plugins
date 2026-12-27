// The texts that people see: the card in the chat, and Settings.

import { askPlugin } from "./plugin.ts";

export const messages = askPlugin.messages({
	en: {
		requestTitle: "Question",
		needsInput: "Needs your input",
		recommended: "Recommended",
		own: "Something else",
		note: "Add a note",
		sendOwn: "Answer with these words",
		pager: (at: number, all: number) => `${at} of ${all}`,
		previous: "Previous question",
		following: "Next question",
		count: (selected: number) => `${selected} selected`,
		skip: "Skip",
		next: "Next",
		send: "Send",
		noAnswer: "No answer",
		failed: "Your answer was not sent. Try again.",
		kindTitle: "Questions",
		toolsNote: "Agents can ask you questions with options, in a card in the chat. The agent waits for your answer.",
		toolsHidden: "Disabled here: agents here and below ask in plain text.",
		askTool: "Ask with options",
	},
	de: {
		requestTitle: "Frage",
		needsInput: "Wartet auf deine Antwort",
		recommended: "Empfohlen",
		own: "Etwas anderes",
		note: "Notiz hinzufügen",
		sendOwn: "Mit diesen Worten antworten",
		pager: (at: number, all: number) => `${at} von ${all}`,
		previous: "Vorherige Frage",
		following: "Nächste Frage",
		count: (selected: number) => `${selected} ausgewählt`,
		skip: "Überspringen",
		next: "Weiter",
		send: "Senden",
		noAnswer: "Keine Antwort",
		failed: "Deine Antwort wurde nicht gesendet. Versuche es noch einmal.",
		kindTitle: "Fragen",
		toolsNote:
			"Agenten können dir Fragen mit Optionen stellen, in einer Karte im Chat. Der Agent wartet auf deine Antwort.",
		toolsHidden: "Hier deaktiviert: Agenten hier und darunter fragen im Text.",
		askTool: "Mit Optionen fragen",
	},
});
