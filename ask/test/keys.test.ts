// What each key does, and what the card reads out of the agent's texts. No page and no server.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type Act, actOf, type Card, type Key, type Place } from "../keys.ts";
import { drawingOf, shownLabel } from "../texts.ts";

const SINGLE: Card = { rows: 4, active: 1, multiple: false };
const MULTIPLE: Card = { ...SINGLE, multiple: true };

function press(key: string, place: Place, card = SINGLE, more: Partial<Key> = {}, atStart = false): Act | undefined {
	const none = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, isComposing: false };
	return actOf({ key, keyCode: 0, ...none, ...more }, place, card, atStart);
}

describe("a key", () => {
	it("on the card moves, answers and turns the page", () => {
		assert.deepEqual(press("ArrowUp", "card"), { kind: "move", row: 0 });
		assert.deepEqual(press("ArrowDown", "card"), { kind: "move", row: 2 });
		assert.deepEqual(press("ArrowDown", "card", { ...SINGLE, active: 3 }), { kind: "move", row: 3 });
		assert.deepEqual(press("Enter", "card"), { kind: "pick", row: 1 });
		assert.deepEqual(press("c", "card"), { kind: "pick", row: 2 });
		assert.deepEqual(press("D", "card", SINGLE, { shiftKey: true }), { kind: "pick", row: 3 });
		assert.deepEqual(press("4", "card"), { kind: "pick", row: 3 });
		assert.deepEqual(press("ArrowLeft", "card"), { kind: "turn", by: -1 });
		assert.deepEqual(press("ArrowRight", "card"), { kind: "turn", by: 1 });
	});

	it("ticks a checkbox with Space and takes the answer with Return", () => {
		assert.deepEqual(press(" ", "card", MULTIPLE), { kind: "pick", row: 1 });
		assert.deepEqual(press("Enter", "card", MULTIPLE), { kind: "next" });
	});

	it("does nothing without a meaning, with Cmd, held down, or from an input method", () => {
		for (const key of ["Escape", "e", "5", "0", "Tab", "F1"]) assert.equal(press(key, "card"), undefined, key);
		for (const more of [
			{ metaKey: true },
			{ ctrlKey: true },
			{ altKey: true },
			{ repeat: true },
			{ isComposing: true },
		])
			assert.equal(press("a", "card", SINGLE, more), undefined, JSON.stringify(more));
		assert.equal(press("Enter", "card", SINGLE, { repeat: true }), undefined);
	});

	it("in the empty message box is only an arrow up or down, or Return", () => {
		assert.deepEqual(press("ArrowDown", "message"), { kind: "move", row: 2 });
		assert.deepEqual(press("Enter", "message"), { kind: "pick", row: 1 });
		for (const key of ["a", "1", " ", "ArrowLeft", "Escape"]) assert.equal(press(key, "message"), undefined, key);
	});

	it("in the input line is text, but Return answers, and Escape or an arrow up leaves it", () => {
		for (const key of ["a", "1", " ", "ArrowLeft", "ArrowDown", "ArrowUp"])
			assert.equal(press(key, "own"), undefined, key);
		assert.deepEqual(press("Enter", "own"), { kind: "next" });
		assert.equal(press("Enter", "own", SINGLE, { shiftKey: true }), undefined, "a new line");
		assert.deepEqual(press("Escape", "own"), { kind: "leave" });
		assert.deepEqual(press("ArrowUp", "own", SINGLE, {}, true), { kind: "move", row: 2 });
	});
});

describe("a text of the agent", () => {
	it("has its recommendation at the end of a label", () => {
		assert.deepEqual(shownLabel("Luxon (Recommended)"), { label: "Luxon", recommended: true });
		assert.deepEqual(shownLabel("Luxon (empfohlen) "), { label: "Luxon", recommended: true });
		for (const label of ["Luxon", "(Recommended) Luxon", "(Recommended)"])
			assert.deepEqual(shownLabel(label), { label, recommended: false });
	});

	it("is a drawing if Markdown would break its columns", () => {
		const box = "┌────┐\n│ OK │\n└────┘";
		assert.equal(drawingOf(box), box);
		assert.equal(drawingOf(`\n\`\`\`\n${box}\n\`\`\`\n`), box);
		assert.equal(drawingOf("```text\nName    Date\n```"), "Name    Date");
		assert.equal(drawingOf("Name      Date\nInvoice   Dec 23"), "Name      Date\nInvoice   Dec 23");
		assert.equal(drawingOf("  +----+\n  | OK |\n  +----+\n"), "  +----+\n  | OK |\n  +----+");
	});

	it("is else Markdown", () => {
		for (const text of [
			"Two **columns**.",
			"| Name    | Date   |\n| ------- | ------ |\n| Invoice | Dec 23 |",
			"```ts\nconst total    = 1;\n```",
			`Before:\n\n\`\`\`\n┌──┐\n\`\`\`\n\nAfter:\n\n\`\`\`\n└──┘\n\`\`\``,
			"- One\n    - Two",
		])
			assert.equal(drawingOf(text), undefined, text);
	});
});
