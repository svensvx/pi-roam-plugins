// The texts that people see in Settings.

import { webPlugin } from "./plugin.ts";

export const messages = webPlugin.messages({
	en: {
		kindTitle: "Web",
		toolsNote: "Agents can search the web and read pages. They get a tool only if its API key is on Pi's machine.",
		toolsHidden: "Disabled here: agents here and below get no web tools.",
		webSearch: "Search the web",
		webFetch: "Read a page",
		exaSearch: "Search with Exa",
		exaContents: "Read pages with Exa",
		deepseekLine: "The default. Needs a DeepSeek key (DEEPSEEK_API_KEY).",
		exaLine: "For weak results of DeepSeek, or alone. Needs an Exa key (EXA_API_KEY).",
	},
	de: {
		kindTitle: "Web",
		toolsNote:
			"Agenten können im Web suchen und Seiten lesen. Sie bekommen ein Werkzeug nur, wenn sein API-Schlüssel auf dem Rechner von Pi liegt.",
		toolsHidden: "Hier deaktiviert: Agenten hier und darunter bekommen keine Web-Werkzeuge.",
		webSearch: "Im Web suchen",
		webFetch: "Eine Seite lesen",
		exaSearch: "Mit Exa suchen",
		exaContents: "Seiten mit Exa lesen",
		deepseekLine: "Der Standard. Braucht einen DeepSeek-Schlüssel (DEEPSEEK_API_KEY).",
		exaLine: "Für schwache Ergebnisse von DeepSeek, oder allein. Braucht einen Exa-Schlüssel (EXA_API_KEY).",
	},
});
