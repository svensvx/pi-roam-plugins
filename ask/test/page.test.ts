// The card in a real browser. It runs only when asked:
// `PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> bun run test`.

import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import {
	BROWSER_SKIP,
	DESKTOP,
	openPage,
	owner,
	PHONE,
	SHOTS,
	TEST_MODEL_PROVIDER,
} from "@earendil-works/pi-roam/v1/testing";
import type { Question } from "../contract.ts";
import { FEATURES, LAYOUT, LIBRARY, Person, ROOT } from "./support.ts";

const CODES: Record<string, number> = {
	ArrowDown: 40,
	ArrowLeft: 37,
	ArrowRight: 39,
	ArrowUp: 38,
	Backspace: 8,
	Enter: 13,
	Escape: 27,
	" ": 32,
};
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A page with a session that asks `questions`, and what a person does with the card. */
async function ask(t: TestContext, questions: readonly Question[], { phone = false } = {}) {
	const page = await openPage(
		{
			plugins: [ROOT, TEST_MODEL_PROVIDER],
			as: owner,
			viewport: phone ? PHONE : DESKTOP,
			colorScheme: phone ? "dark" : "light",
		},
		context,
	);
	t.after(() => page.close(context));
	const { browser } = page;
	const person = new Person(() => page.server, page.as);
	const session = await person.askedBy(questions);
	const read = <T>(script: string) => browser.evaluate<T>(script);
	const open = async () => {
		await page.open(`/at/w/${session}`);
		await browser.wait(`document.querySelector("[data-ask-form]") !== null`);
		// Keys from outside the card wait for half a second.
		await pause(600);
	};
	await open();
	return {
		page,
		browser,
		person,
		read,
		open,
		result: () => person.result(session),
		option: (label: string) => browser.click(`[data-ask-option="${label}"]`),
		control: (name: string) => browser.click(`[data-ask-control="${name}"]`),
		write: (text: string) => browser.type("[data-ask-own]", text),
		/** Presses the keys one after the other, in the element with the focus. */
		press: async (...keys: string[]) => {
			for (const key of keys) {
				const text = key === "Enter" ? "\r" : key.length === 1 ? key : undefined;
				const windowsVirtualKeyCode = CODES[key] ?? key.toUpperCase().charCodeAt(0);
				const type = text === undefined ? "rawKeyDown" : "keyDown";
				await browser.call("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode, ...(text && { text }) });
				await browser.call("Input.dispatchKeyEvent", { type: "keyUp", key, windowsVirtualKeyCode });
				await pause(50);
			}
		},
		tap: async (selector: string) => {
			const { x, y, width, height } = await browser.box(selector);
			const touchPoints = [{ x: x + width / 2, y: y + height / 2 }];
			await browser.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints });
			await browser.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
			await pause(400);
		},
		focusCard: () => read(`document.querySelector("[data-ask-form] [data-ask-row][tabindex='0']").focus()`),
		/** Waits until the card shows this question. */
		shows: ({ question }: Question) =>
			browser.wait(`document.querySelector("[data-ask-form]")?.textContent.includes(${JSON.stringify(question)})`),
		/** The options with the mark of an answer. */
		chosen: () =>
			read<string[]>(
				`[...document.querySelectorAll("[data-ask-option]:is([aria-pressed=true], [aria-checked=true])")].map((row) => row.dataset.askOption)`,
			),
		own: () => read<string>(`document.querySelector("[data-ask-own]").value`),
		shot: (name: string) => browser.screenshot(`${SHOTS}/ask-${name}.png`),
	};
}

describe("the card in the chat", { skip: BROWSER_SKIP }, () => {
	it("takes an answer to each kind of question by click", async (t) => {
		const card = await ask(t, [LIBRARY, FEATURES, LAYOUT]);
		await card.shot("single");
		await card.option("Luxon (Recommended)");
		await card.shows(FEATURES);
		assert.equal(await card.read(`document.querySelector("[data-ask-control=go]").disabled`), true, "no answer yet");
		await card.option("Search");
		await card.option("Export");
		await card.option("Dark mode");
		await card.option("Search");
		await card.write("Undo");
		assert.equal(await card.browser.text("[data-ask-count]"), "3 selected");
		await card.shot("multiple");
		await card.control("go");
		await card.shows(LAYOUT);
		await card.option("Cards");
		assert.equal(
			await card.result(),
			[
				"The user answered.",
				'"Which library should we use?"\n- Selected: Luxon (Recommended)',
				'"Which features do you want?"\n- Selected: Export\n- Selected: Dark mode\n- In the user\'s words: Undo',
				'"Which layout do you want?"\n- Selected: Cards',
			].join("\n\n"),
		);
		await card.browser.wait(`document.querySelector("[data-ask-answers]") !== null`);
		assert.equal(
			await card.read(`document.querySelector("[data-ask-answers]").innerText.replace(/\\n+/g, "\\n")`),
			"Which library should we use?\nLuxon\nWhich features do you want?\nExport, Dark mode\nUndo\nWhich layout do you want?\nCards",
		);
		await card.shot("answered");
		assert.deepEqual(card.browser.errors, []);
	});

	it("takes an answer to each kind of question by keyboard", async (t) => {
		const card = await ask(t, [LIBRARY, FEATURES, LAYOUT, LIBRARY_TOO]);
		// The message box has the focus, and it is empty.
		assert.equal(await card.read(`document.activeElement.closest("[data-composer]") !== null`), true);
		await card.press("ArrowDown", "Enter");
		await card.shows(FEATURES);
		await card.focusCard();
		await card.press("ArrowDown", " ", "a", "2", "3");
		assert.deepEqual(await card.chosen(), ["Search", "Dark mode"]);
		await card.press("Enter");
		await card.shows(LAYOUT);
		assert.equal(await card.read(`document.activeElement.dataset.askOption`), "List", "the focus stays on the card");
		// With the focus nowhere, the letters work too.
		await card.read(`document.activeElement.blur()`);
		await card.press("b");
		await card.shows(LIBRARY_TOO);
		await card.focusCard();
		// The letter of the last row goes to the input line.
		await card.press("c", "N", "o", "n", "e", "Enter");
		assert.equal(
			await card.result(),
			[
				"The user answered.",
				'"Which library should we use?"\n- Selected: Day.js',
				'"Which features do you want?"\n- Selected: Search\n- Selected: Dark mode',
				'"Which layout do you want?"\n- Selected: Cards',
				'"Which library for the tests?"\n- In the user\'s words: None',
			].join("\n\n"),
		);
		assert.equal(await card.read(`document.activeElement.closest("[data-composer]") !== null`), true, "back there");
		assert.deepEqual(card.browser.errors, []);
	});

	it("leaves the keys to a person who writes, and Escape closes nothing", async (t) => {
		const card = await ask(t, [LIBRARY, FEATURES]);
		await card.press("a", "b", " ", "1");
		assert.equal(await card.browser.text("[data-composer] [data-message]"), "ab 1");
		// Return a moment after the last letter went is not an answer.
		await card.press("Backspace", "Backspace", "Backspace", "Backspace", "Enter");
		assert.equal(await card.browser.text("[data-composer] [data-message]"), "");
		await card.shows(LIBRARY);
		await card.browser.click("[data-ask-own]");
		await card.press("b", "a", "d", " ", "2", "ArrowLeft", "ArrowRight");
		assert.equal(await card.own(), "bad 2");
		await card.shows(LIBRARY);
		await card.press("Escape", "Escape");
		assert.equal(await card.own(), "bad 2");
		assert.equal(await card.read(`document.activeElement.dataset.askOption`), "Day.js");
		assert.equal(await card.person.waiting(), 1);
		assert.deepEqual(card.browser.errors, []);
	});

	it("keeps each answer back and forth, and over a reload", async (t) => {
		const card = await ask(t, [LIBRARY, FEATURES, LAYOUT]);
		await card.option("Day.js");
		await card.shows(FEATURES);
		await card.option("Export");
		await card.press("ArrowLeft");
		await card.shows(LIBRARY);
		assert.deepEqual(await card.chosen(), ["Day.js"]);
		// With a selected option, the text is a note to it.
		assert.equal(await card.read(`document.querySelector("[data-ask-own]").placeholder`), "Add a note");
		await card.write("Pin the version.");
		await card.shot("note");
		await card.press("Enter");
		await card.shows(FEATURES);
		assert.deepEqual(await card.chosen(), ["Export"]);
		await card.control("next");
		await card.shows(LAYOUT);

		await card.open();
		await card.shows(LAYOUT);
		await card.control("previous");
		await card.shows(FEATURES);
		assert.deepEqual(await card.chosen(), ["Export"]);
		await card.control("previous");
		assert.equal(await card.own(), "Pin the version.");
		await card.control("next");
		await card.control("next");
		await card.option("List");
		assert.match(
			await card.result(),
			/- Selected: Day\.js\n- In the user's words: Pin the version\.\n[\s\S]*- Selected: Export\n[\s\S]*- Selected: List$/,
		);
	});

	it("takes own words in the place of an option, or as a note to the next one", async (t) => {
		const card = await ask(t, [LIBRARY, LAYOUT, LIBRARY_TOO]);
		await card.option("Day.js");
		await card.shows(LAYOUT);
		await card.control("previous");
		// The letter of the last row lets go of the option.
		await card.browser.click("[data-ask-own-letter]");
		assert.deepEqual(await card.chosen(), []);
		await card.press("N", "o");
		await card.control("own");
		await card.shows(LAYOUT);
		await card.write("With a border");
		await card.option("Cards");
		await card.shows(LIBRARY_TOO);
		await card.control("skip");
		assert.equal(
			await card.result(),
			[
				"The user answered.",
				'"Which library should we use?"\n- In the user\'s words: No',
				'"Which layout do you want?"\n- Selected: Cards\n- In the user\'s words: With a border',
				'"Which library for the tests?"\n- No answer',
			].join("\n\n"),
		);
	});

	it("skips one question, and closes the questions if none has an answer", async (t) => {
		const card = await ask(t, [LIBRARY, FEATURES]);
		await card.option("Day.js");
		await card.shows(FEATURES);
		await card.control("previous");
		await card.shows(LIBRARY);
		await card.control("skip");
		await card.shows(FEATURES);
		assert.equal(await card.person.waiting(), 1);
		await card.control("skip");
		assert.match(await card.result(), /^The user closed the questions without an answer/);
		await card.browser.wait(`document.querySelector("[data-ask-answers]") !== null`);
		assert.match(await card.browser.text("[data-ask-answers]"), /No answer.*No answer/);
	});

	it("answers one question with a double click", async (t) => {
		const card = await ask(t, [LIBRARY, LIBRARY_TOO]);
		const { x, y } = await card.browser.box('[data-ask-option="Day.js"]');
		for (const clickCount of [1, 2])
			for (const type of ["mousePressed", "mouseReleased"])
				await card.browser.call("Input.dispatchMouseEvent", {
					type,
					x: x + 80,
					y: y + 20,
					button: "left",
					clickCount,
				});
		await card.shows(LIBRARY_TOO);
		await pause(200);
		assert.deepEqual(await card.chosen(), []);
		assert.equal(await card.person.waiting(), 1);
	});

	it("shows the preview of the active option, and of the option under the pointer", async (t) => {
		const card = await ask(t, [LAYOUT]);
		const shown = () =>
			card.read<string>(`document.querySelector("[data-ask-preview][data-shown]").dataset.askPreview`);
		assert.equal(await shown(), "List");
		const height = await card.browser.box("[data-ask-card]");
		await card.press("ArrowDown");
		assert.equal(await shown(), "Cards");
		const { x, y } = await card.browser.box('[data-ask-option="List"]');
		await card.browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + 60, y: y + 20 });
		assert.equal(await shown(), "List");
		await card.shot("preview");
		assert.deepEqual(await card.browser.box("[data-ask-card]"), height, "the card does not move");
		const columns = `[...document.querySelectorAll("[data-ask-preview] pre")].map((it) => it.textContent.split("\\n")[1])`;
		assert.deepEqual(await card.read(columns), ["| Invoice | Dec 23 |", "[ Dec 23  ] [ Dec 22  ]"]);
		assert.equal(await card.read(`document.querySelector("[data-ask-control=next]")`), null, "no pager");
	});

	it("shows only the card in each frame, and the head of Pi Roam's card only to a screen reader", async (t) => {
		const card = await ask(t, [LIBRARY]);
		assert.match(await card.browser.text("[data-ask-frame] > :first-child"), /^Question/);
		await card.read(`void (() => {
			globalThis.wrong = [];
			const frame = document.querySelector("[data-ask-frame]");
			(function look() {
				const seen = [...frame.children].filter((it) => it.getBoundingClientRect().width > 1);
				if (seen.length !== 1 || !seen[0].textContent.includes("Which library")) wrong.push(seen.map((it) => it.textContent));
				requestAnimationFrame(look);
			})();
		})()`);
		await card.option("Day.js");
		await card.result();
		await card.browser.wait(`document.querySelector("[data-ask-answers]") !== null`);
		// Another request makes the page read this one again.
		await card.person.askedBy([LAYOUT]);
		await card.person.reply(async () => {});
		await pause(1500);
		assert.deepEqual(await card.read("wrong"), []);
		assert.equal(await card.read(`document.querySelectorAll("[data-ask-copy]").length`), 0);
		assert.equal(await card.read(`document.querySelectorAll("[data-ask-frame] [data-ask-answers]").length`), 1);
	});

	it("closes for a message that the person types instead", async (t) => {
		const card = await ask(t, [LAYOUT]);
		await card.browser.type("[data-composer] [data-message]", "Cards, but with three columns.");
		await card.press("Enter");
		assert.match(await card.result(), /^The user closed the questions without an answer/);
		await card.browser.wait(`document.querySelector("[data-ask-form]") === null`);
		assert.equal(await card.person.waiting(), 0);
		assert.deepEqual(card.browser.errors, []);
	});

	it("has room for a finger on a phone, and shows a preview before it answers", async (t) => {
		const card = await ask(t, [FEATURES, LAYOUT], { phone: true });
		await card.tap('[data-ask-option="Search"]');
		await card.shot("phone-multiple");
		const small = `[...document.querySelectorAll("[data-ask-form] button:not([aria-hidden])")]
			.map((it) => [it.textContent || it.ariaLabel, it.getBoundingClientRect()])
			.filter(([, { width, height }]) => width < 44 || height < 44).map(([name]) => name)`;
		assert.deepEqual(await card.read(small), []);
		await card.tap('[data-ask-control="go"]');
		await card.shows(LAYOUT);
		assert.deepEqual(await card.read(small), []);
		await card.tap('[data-ask-option="Cards"]');
		assert.equal(
			await card.read(`document.querySelector("[data-ask-preview][data-shown]").dataset.askPreview`),
			"Cards",
		);
		assert.equal(await card.person.waiting(), 1, "the first tap does not answer");
		await card.shot("phone-preview");
		await card.tap('[data-ask-option="Cards"]');
		assert.match(await card.result(), /- Selected: Search\n[\s\S]*- Selected: Cards$/);
		assert.deepEqual(card.browser.errors, []);
	});
});

describe("the card in the Inbox", { skip: BROWSER_SKIP }, () => {
	it("has the draft of the chat, and sends the answers", async (t) => {
		const card = await ask(t, [LIBRARY, FEATURES]);
		await card.option("Day.js");
		await card.shows(FEATURES);
		await card.option("Export");
		await card.browser.click("[data-coding-inbox-entry]");
		await card.browser.click("[data-coding-inbox-row]");
		await card.browser.wait(`document.querySelector("[data-ask-form=inbox]") !== null`);
		await card.shows(FEATURES);
		assert.deepEqual(await card.chosen(), ["Export"]);
		await card.shot("inbox");
		await card.control("go");
		assert.match(await card.result(), /- Selected: Day\.js\n[\s\S]*- Selected: Export$/);
		assert.deepEqual(card.browser.errors, []);
	});
});

const LIBRARY_TOO: Question = { ...LIBRARY, question: "Which library for the tests?", header: "Tests" };
