// Takes the pictures of the README: `CHROMIUM_BIN=<chromium> bun run pictures`. The sessions are invented, on a test server.
// `LOOK=<folder>:<folder>` adds plugins, such as another look.

import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { DESKTOP, openPage, owner, TEST_MODEL_PROVIDER } from "@earendil-works/pi-roam/v1/testing";
import type { Question } from "../ask/contract.ts";
import { ROOT as ASK, Person } from "../ask/test/support.ts";
import { Chat, calls, list, runs, TODO, writes } from "../todo/test/support.ts";

const QUESTIONS: Question[] = [
	{
		question: "How should people reserve a book?",
		header: "Reserve",
		options: [
			{ label: "A short form (Recommended)", description: "No account. You get an email for each book." },
			{ label: "A shared list", description: "Quick to build, but everybody sees who takes what." },
			{ label: "With accounts", description: "People see all their books. This takes the most work." },
		],
	},
	{
		question: "Which pages do you want at the start?",
		header: "Pages",
		multiSelect: true,
		options: [
			{ label: "All books", description: "With a search." },
			{ label: "How it works", description: "Three short steps." },
			{ label: "Dates", description: "The next swap days." },
		],
	},
];

const TITLE = "I build the site in six steps, and I test each one before the next.";
const STEPS = [
	"Read the list of books",
	"Make the page with all books",
	"Add the form to reserve a book",
	"Send an email for each reservation",
	"Test the site on a phone",
	"Write a short guide for the neighbors",
];

const WEB = fileURLToPath(new URL("../web/", import.meta.url));
const wikipedia = (page: string) => `https://en.wikipedia.org/wiki/${page}`;
const FOUND = [
	{ url: wikipedia("Little_Free_Library"), title: "Little Free Library" },
	{ url: wikipedia("Public_bookcase"), title: "Public bookcase" },
	{ url: wikipedia("BookCrossing"), title: "BookCrossing" },
];
const READ = { title: "Public bookcase", content: "A public bookcase is a cabinet for the exchange of books." };
const ANSWER = `Here are three ways:

- [Little Free Library](${wikipedia("Little_Free_Library")}): a small box on a post, since 2009. Take a book or leave one.
- [Public bookcase](${wikipedia("Public_bookcase")}): an open shelf in a public place. The use is free and anonymous.
- [BookCrossing](${wikipedia("BookCrossing")}): leave a book in a public place, and somebody else finds it.`;

// A fake web, so no request goes out. Each session runs in a process of its own, and NODE_OPTIONS brings the fake there.
// No HTTP header can hold this key: if the fake is missing, the call fails before it leaves the computer.
process.env.DEEPSEEK_API_KEY = "not\na key";
process.env.EXA_API_KEY = "not\na key";
const FAKE_WEB = `globalThis.fetch = async (url) => {
	if (url === "https://api.deepseek.com/v1/tools/search") return Response.json(${JSON.stringify({ results: FOUND })});
	if (url === "https://api.deepseek.com/v1/tools/fetch") return Response.json(${JSON.stringify(READ)});
	throw new Error("No request goes out: " + url);
};`;
process.env.NODE_OPTIONS = `--import=data:text/javascript,${encodeURIComponent(FAKE_WEB)}`;

const OUT = process.env.OUT ?? fileURLToPath(new URL(".", import.meta.url));
const look = (process.env.LOOK ?? "").split(":").filter((folder) => folder !== "");

const page = await openPage(
	{ plugins: [ASK, TODO, WEB, ...look, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP, colorScheme: "light" },
	context,
);
const { browser } = page;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The chat from `message` of the person to the end of `last`. */
async function shoot(name: string, message: string, last: string): Promise<void> {
	const { width, height } = DESKTOP;
	await browser.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: false });
	await browser.evaluate("document.fonts.ready.then(() => true)");
	// The chat goes to its end, and the marks of the list change slowly.
	await pause(1500);
	const clip = await browser.evaluate<object>(`(() => {
		const words = document.evaluate(${JSON.stringify(`//*[@data-row-key]//text()[contains(., "${message}")]`)}, document, null, 9);
		const said = words.singleNodeValue.parentElement;
		const { x, width } = said.closest("[data-row-key]").getBoundingClientRect();
		// Below the line "Start of conversation", and above the line of the running step.
		const y = said.getBoundingClientRect().y - 28;
		const { bottom } = document.querySelector(${JSON.stringify(last)}).getBoundingClientRect();
		return { x, y, width, height: bottom + 20 - y, scale: 1 };
	})()`);
	const { data } = (await browser.call("Page.captureScreenshot", { format: "webp", quality: 90, clip })) as {
		data: string;
	};
	mkdirSync(OUT, { recursive: true });
	writeFileSync(`${OUT}/${name}.webp`, Buffer.from(data, "base64"));
}

try {
	const person = new Person(() => page.server, page.as);
	const wish = "Build a small website for the book swap in our street.";
	const asked = await person.askedBy(QUESTIONS, { name: "Book swap site", message: wish });
	await page.open(`/at/w/${asked}`);
	await browser.wait(`document.querySelector("[data-ask-form]") !== null`);
	await shoot("question", wish, "[data-ask-card]");

	const chat = await Chat.start(page.server, page.as, {
		name: "Book swap site",
		commands: ["books", "site"],
		script: [
			calls(writes(list(STEPS, 0), TITLE), runs("books")),
			calls(writes(list(STEPS, 2)), runs("site")),
			"The site is ready.",
		],
	});
	await page.open(`/at/w/${chat.session}`);
	const start = "A short form is good. Start with the list of all books.";
	await chat.say(start);
	await browser.wait(`document.querySelector("[data-todo-card]") !== null`);
	chat.end("books");
	await browser.wait(`document.querySelectorAll("[data-todo-status=completed]").length === 2`);
	await shoot("to-do-list", start, "[data-todo-card]");
	chat.end("site");

	// Each step has a row of its own: "Every step" in the settings of a person.
	const client = await page.server.client(page.as, context);
	await client.root(async (ctx) => {
		const detail = await ctx.get(MyPreferences, { key: "pi.transcript.detail" });
		await detail.set({ version: 1, value: 4 }, ctx);
	}, context);
	const search = await Chat.start(page.server, page.as, {
		name: "Book swap site",
		script: [
			calls({ tool: "web_search", args: { query: "how streets swap books" } }),
			calls({ tool: "web_fetch", args: { url: wikipedia("Public_bookcase") } }),
			ANSWER,
		],
	});
	await page.open(`/at/w/${search.session}`);
	const question = "How do other streets swap books? Look it up.";
	await search.say(question);
	await browser.wait(`document.querySelector("[data-transcript-answer-foot]") !== null`);
	await shoot("web-search", question, "[data-transcript-answer-foot]");
} finally {
	await page.close(context);
}
