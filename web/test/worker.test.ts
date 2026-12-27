// The tools as a session's agent gets them: a real server and worker, with a fake model and a fake web.

import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type AnyKind,
	BACKGROUND_CONTEXT as context,
	type IdOf,
	type ThingId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	builtInPlugin,
	ids,
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { WEB_SWITCHES, WebToolsKind } from "../contract.ts";
import { fakeKeys, fakeWeb, writeKeychain, writeLogin } from "./support.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let server: TestServer;
/** The session with all keys. */
let h: TestHarness;

/** What gives the real keys back after the last test. */
const undo: (() => unknown)[] = [];

before(async () => {
	server = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	await fakeKeys({ after: (fn) => undo.unshift(fn) });
	h = await session();
});

after(async () => {
	try {
		await h?.close(context);
	} finally {
		await server?.close(context);
		for (const each of undo) await each();
	}
});

/** A new session. Its worker looks for the keys now. */
async function session(): Promise<TestHarness> {
	const location = { machine: await seeded(ThisDevice), folder: ids.folder(server.home) };
	return testHarness(server, { plugins: [ROOT, builtInPlugin("environments")], location }, context);
}

/** The one thing of `Kind` that its plugin seeds in Pi. */
async function seeded<K extends AnyKind>(Kind: K): Promise<IdOf<K>> {
	const find = async () =>
		server.host.root(async (ctx) => (await ctx.get(OneThing, { kind: Kind.name })).thing.value, context);
	return (await find()) as ThingId as IdOf<K>;
}

/** Lets the model call one tool. Gives the web tools that the model was offered, and the result that it read. */
async function use(tool: string, args: Record<string, unknown>, h: TestHarness) {
	const offered = new Set<string>();
	h.respond([
		({ messages }) => {
			for (const message of messages) {
				if (message.role !== "system") continue;
				for (const { name } of message.toolsRemoved ?? []) offered.delete(name);
				for (const { name } of message.toolsAdded ?? []) offered.add(name);
			}
			return fauxAssistantMessage([fauxToolCall(tool, args as never)], { stopReason: "toolUse" });
		},
		fauxAssistantMessage([fauxText("Done.")]),
	]);
	assert.equal((await h.ask("Search.", context)).status, "done");
	return { offered: [...offered].filter((name) => /^(web|exa)_/.test(name)).sort(), result: h.results().at(-1)! };
}

/** Fifty results that are together too long for the model. */
const LONG = Array.from({ length: 50 }, (_, index) => ({
	url: `https://example.com/${index}`,
	title: null,
	content: "🧠".repeat(1000),
}));

describe("the web tools of an agent", () => {
	it("are four with both keys, and the model calls them directly", async (t) => {
		fakeWeb(t, () => Response.json({ results: [{ url: "https://example.com/", title: null }] }));
		const { offered, result } = await use("web_search", { query: "test" }, h);
		assert.deepEqual(offered, [...WEB_SWITCHES].sort());
		assert.equal(result.isError, false, result.text);
		assert.equal(JSON.parse(result.text).results[0].url, "https://example.com/");
	});

	it("are only those that have a key", async (t) => {
		const { home } = await fakeKeys(t);
		await writeLogin(home, {});
		/** What the first request of a new session has. */
		const offeredFirst = async () => {
			const h = await session();
			try {
				const { offered } = await use("codemode", { code: "return 1" }, h);
				assert.deepEqual(h.errors, []);
				return offered;
			} finally {
				await h.close(context);
			}
		};
		assert.deepEqual(await offeredFirst(), ["exa_contents", "exa_search"]);
		await writeKeychain(home, {});
		assert.deepEqual(await offeredFirst(), []);
	});

	it("give a failure to the model as an error", async (t) => {
		fakeWeb(t, () => Response.json({ error: { message: "Insufficient Balance" } }, { status: 402 }));
		const { result } = await use("web_fetch", { url: "https://example.com/" }, h);
		assert.equal(result.isError, true);
		assert.match(result.text, /HTTP 402: Insufficient Balance/);
	});

	it("cut a long output for the model, and save all of it in a file", async (t) => {
		fakeWeb(t, () => Response.json({ results: LONG }));
		const { result } = await use("web_search", { query: "test", count: 50, need_content: true }, h);
		assert.equal(result.isError, false, result.text.slice(-500));
		assert.ok(Buffer.byteLength(result.text) < 52 * 1024, `${Buffer.byteLength(result.text)} bytes`);
		const path = /Full output: (\S+\.json)/.exec(result.text)?.[1];
		assert.ok(path, result.text.slice(-500));
		t.after(() => rm(path, { force: true }));
		assert.deepEqual(JSON.parse(await readFile(path, "utf8")).results, LONG);
	});

	it("give a script the whole value", async (t) => {
		fakeWeb(t, (index) =>
			Response.json(index === 0 ? { results: LONG } : { title: "Long", content: "line\n".repeat(30_000) }),
		);
		const code = `
			const found = await tools.web_search({ query: "test", count: 50, need_content: true });
			const page = await tools.web_fetch({ url: found.results[0].url });
			return { results: found.results.length, last: found.results.at(-1).url, lines: page.split("\\n").length };`;
		const { result } = await use("codemode", { code }, h);
		assert.equal(result.isError, false, result.text);
		const value = JSON.parse(result.text.slice(result.text.indexOf("{")));
		assert.deepEqual(value, { results: 50, last: "https://example.com/49", lines: 30_005 });
	});

	it("are gone when their switch is off", async () => {
		const thing = await seeded(WebToolsKind);
		const workspace = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		const page = await server.client(await owner(server, context), context);
		await page.root(async (ctx) => {
			const edit = withTicks(await ctx.get(WebToolsKind.contract, { workspace, thing }), "edit");
			await edit!.switchTool({ tool: "exa_search", on: false }, ctx);
		}, context);
		// The worker hears of the switch a moment later.
		let offered: string[] = [];
		for (let turn = 0; turn < 20 && offered.length !== 3; turn++)
			({ offered } = await use("codemode", { code: "return 1" }, h));
		assert.deepEqual(offered, ["exa_contents", "web_fetch", "web_search"]);
	});

	it("caused no error in the server or the worker", () => {
		assert.deepEqual(server.errors, []);
		assert.deepEqual(h.errors, []);
	});
});
