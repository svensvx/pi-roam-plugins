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
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import type { Todo } from "../contract.ts";
import { Chat, calls, list, runs, TODO, writes } from "./support.ts";

const STEPS = ["Count the files", "Read the latest commit", "Count the tests", "List the scripts"];
const COMMANDS = ["count-files", "latest-commit", "count-tests", "list-scripts"];
const TITLE = "I look at the project in four small steps.";

/** What the page shows of the to-do lists and of the lines of steps in the chat. */
type Seen = {
	/** Each card: its title, and its steps with their status. */
	readonly cards: { readonly title: string | null; readonly steps: string[]; readonly turns: boolean }[];
	/** The words of each line of steps that has a height. */
	readonly lines: string[];
};
const SEE = `(() => ({
	cards: [...document.querySelectorAll("[data-todo-card]")].map((card) => ({
		title: card.querySelector("p")?.textContent ?? null,
		steps: [...card.querySelectorAll("li")].map((step) => step.dataset.todoStatus + " " + step.lastElementChild.textContent),
		turns: card.getAnimations({ subtree: true }).some(({ animationName, playState }) => animationName && playState === "running"),
	})),
	lines: [...document.querySelectorAll("[data-transcript-activity]")]
		.filter((line) => line.closest("[data-row-key]").offsetHeight > 0)
		.map((line) => line.querySelector("[data-current]").textContent),
}))()`;

const seenAs = (todos: readonly Todo[]) => todos.map(({ content, status }) => `${status} ${content}`);

async function open(t: TestContext, options: Parameters<typeof Chat.start>[2], viewport: Viewport = DESKTOP) {
	const page = await openPage({ plugins: [TODO, TEST_MODEL_PROVIDER], as: owner, viewport }, context);
	t.after(() => page.close(context));
	const { browser } = page;
	const chat = await Chat.start(page.server, page.as, options);
	await page.open(`/at/w/${chat.session}`);
	const see = () => browser.evaluate<Seen>(SEE);
	/** Waits until the last card has these steps, and its first change is over. */
	const shows = async (todos: readonly Todo[]) => {
		const wanted = JSON.stringify(seenAs(todos));
		await browser.wait(`JSON.stringify(${SEE}.cards.at(-1)?.steps) === ${JSON.stringify(wanted)}`);
		// The ring is an animation without an end, so only the changes of the marks count.
		await browser.wait(
			`!document.getAnimations().some((each) => each instanceof CSSTransition && each.effect.target.closest("[data-todo-card]"))`,
		);
	};
	/** Waits for the last words of the agent, and for the end of its run. */
	const says = (words: string) =>
		browser.wait(
			`document.body.innerText.includes(${JSON.stringify(words)}) && !document.querySelector("[data-transcript-working]")`,
		);
	return { page, browser, chat, see, shows, says };
}

describe("the card of a plan", { skip: BROWSER_SKIP }, () => {
	for (const [name, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const)
		it(`changes in its place from start to end, and stays (${name})`, async (t) => {
			const at = (done: number) => writes(list(STEPS, done), done === 0 ? TITLE : undefined);
			const script = [
				calls(at(0)),
				calls(runs(COMMANDS[0]!)),
				...[1, 2, 3].map((done) => calls(at(done), runs(COMMANDS[done]!))),
				calls(at(4)),
				"The project is small.",
			];
			const { page, browser, chat, see, shows, says } = await open(t, { script, commands: COMMANDS }, viewport);
			await chat.say("Look at the project.");
			for (const [done, command] of COMMANDS.entries()) {
				await shows(list(STEPS, done));
				await browser.wait(`document.querySelector("[data-transcript-working]") !== null && ${SEE}.cards[0].turns`);
				const { cards, lines } = await see();
				assert.equal(cards.length, 1);
				assert.equal(cards[0]?.title, TITLE);
				assert.equal(lines.length, 1, `only the line of the work: ${lines.join(" | ")}`);
				if (done === 1) await browser.screenshot(`${SHOTS}/todo-${name}-working.png`);
				chat.end(command);
			}
			await says("The project is small.");
			await shows(list(STEPS, 4));
			const end = await see();
			assert.equal(end.cards.length, 1);
			assert.equal(end.cards[0]?.turns, false);
			assert.equal(end.lines.length, 1, end.lines.join(" | "));
			assert.match(end.lines[0]!, /^Ran 4 commands\b/);
			assert.doesNotMatch(end.lines[0]!, /to-do/i);
			await browser.screenshot(`${SHOTS}/todo-${name}-done.png`);

			await page.open(`/at/w/${chat.session}`);
			await shows(list(STEPS, 4));
			assert.deepEqual((await see()).lines.length, 1);
			assert.deepEqual(browser.errors, []);
		});

	it("turns no more after a stop, and a new plan makes a new card", async (t) => {
		const NEXT = ["Write the notes", "Send them"];
		const script = [
			calls(writes(list(STEPS, 1)), runs(COMMANDS[0]!)),
			calls(writes(list(NEXT, 0))),
			calls(writes(list(NEXT, 2))),
			"Sent.",
		];
		const { browser, chat, see, shows, says } = await open(t, { script, commands: COMMANDS });
		await chat.say("Look at the project.");
		await shows(list(STEPS, 1));
		await browser.wait(`${SEE}.cards[0].turns`);
		await chat.stop();
		await browser.wait(`!${SEE}.cards[0].turns`);
		assert.deepEqual((await see()).cards[0]?.steps, seenAs(list(STEPS, 1)));
		await browser.screenshot(`${SHOTS}/todo-stopped.png`);

		await chat.say("Write notes instead.");
		await says("Sent.");
		await shows(list(NEXT, 2));
		const { cards } = await see();
		assert.deepEqual(
			cards.map(({ steps, title }) => ({ steps, title })),
			[
				{ steps: seenAs(list(STEPS, 1)), title: null },
				{ steps: seenAs(list(NEXT, 2)), title: null },
			],
		);
		assert.ok(cards.every(({ turns }) => !turns));
		assert.deepEqual(browser.errors, []);
	});

	it("adds no line to the chat for calls that only change the list, also after a bad one", async (t) => {
		const bad = list(STEPS, 0).map((todo) => ({ ...todo, status: "in_progress" as const }));
		const script = [
			calls(writes(list(STEPS, 0))),
			"Shall I go on?",
			calls(writes(bad)),
			calls(writes(list(STEPS, 1))),
			"One is done.",
		];
		const { browser, chat, see, shows, says } = await open(t, { script });
		await chat.say("Look at the project.");
		await says("Shall I go on?");
		await chat.say("Yes.");
		await says("One is done.");
		await shows(list(STEPS, 1));
		const { cards, lines } = await see();
		assert.equal(cards.length, 1);
		assert.equal(cards[0]?.turns, false, "the agent does not work now");
		assert.deepEqual(lines, []);
		assert.deepEqual(browser.errors, []);
	});

	it("keeps a long list calm: ten steps show, and the step in progress is in view", async (t) => {
		const many = Array.from({ length: 30 }, (_, at) => `Step ${at + 1} of a long plan`);
		const { browser, chat, shows } = await open(t, {
			script: [calls(writes(list(many, 20), TITLE), runs("wait"))],
			commands: ["wait"],
		});
		await chat.say("Go.");
		await shows(list(many, 20));
		const { card, step } = await browser.evaluate<Record<"card" | "step", { top: number; bottom: number }>>(`(() => {
			const box = (selector) => { const { top, bottom } = document.querySelector(selector).getBoundingClientRect(); return { top, bottom }; };
			return { card: box("[data-todo-card]"), step: box("[data-todo-card] li[data-todo-status=in_progress]") };
		})()`);
		assert.ok(card.bottom - card.top < 380, `${card.bottom - card.top} px`);
		assert.ok(step.top > card.top && step.bottom < card.bottom, "the step in progress is in the card");
		await browser.screenshot(`${SHOTS}/todo-long.png`);
	});

	it("moves nothing with reduced motion", async (t) => {
		const { browser, chat, see, shows } = await open(t, {
			script: [calls(writes(list(STEPS, 0)), runs("wait"))],
			commands: ["wait"],
		});
		await browser.call("Emulation.setEmulatedMedia", {
			features: [{ name: "prefers-reduced-motion", value: "reduce" }],
		});
		await chat.say("Go.");
		await shows(list(STEPS, 0));
		await browser.wait(`document.querySelector("[data-todo-card][data-todo-working]") !== null`);
		assert.equal((await see()).cards[0]?.turns, false);
	});

	it("shows the words of the agent as plain text", async (t) => {
		const words = ['<img src="x" onerror="document.title = 1">', "[here](javascript:alert(1)) and **bold**"];
		const { browser, chat, shows } = await open(t, { script: [calls(writes(list(words, 0), words[0])), "Ok."] });
		await chat.say("Go.");
		await shows(list(words, 0));
		assert.equal(await browser.text("[data-todo-card] p"), words[0]);
		assert.equal(
			await browser.evaluate(`document.querySelector("[data-todo-card] :is(a, img, strong)") === null`),
			true,
		);
	});
});
