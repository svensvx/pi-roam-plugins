// A run that only updated the list has a line in the chat without words: "· 1 step". Pi Roam has no way to leave out a
// call, so this hides such a line. If a new Pi Roam draws the line in another way, the line shows again, and
// `test/page.test.ts` fails. No other part of the card depends on this file.

import { useEffect } from "react";
import "./empty-lines.css";

const LINE = "[data-transcript-activity]";
const HIDDEN = "data-todo-empty-line";

/** Watches each chat of the page, for the life of the page. */
export function HideEmptyLines(): null {
	useEffect(() => {
		const lines = (node: Node) =>
			node instanceof Element
				? [node.closest(LINE), ...node.querySelectorAll(LINE)]
				: [node.parentElement?.closest(LINE)];
		const observer = new MutationObserver((changes) => {
			const changed = new Set(changes.flatMap(({ target, addedNodes }) => [target, ...addedNodes]).flatMap(direct));
			for (const line of changed) mark(line);
		});
		/** The lines that a change concerns. Most changes are in an answer, so only an added node is searched. */
		const direct = (node: Node) => lines(node).filter((line) => line instanceof Element);
		for (const line of document.querySelectorAll(LINE)) mark(line);
		observer.observe(document.body, { childList: true, subtree: true, characterData: true });
		return () => {
			observer.disconnect();
			for (const row of document.querySelectorAll(`[${HIDDEN}]`)) row.removeAttribute(HIDDEN);
		};
	}, []);
	return null;
}

function mark(line: Element): void {
	line.closest("[data-row-key]")?.toggleAttribute(HIDDEN, isEmpty(line));
}

/** The words of a finished run are the first text of its item. A run that goes on starts with an icon. */
function isEmpty(line: Element): boolean {
	return line.querySelector("[data-current]")?.firstChild instanceof HTMLSpanElement;
}
