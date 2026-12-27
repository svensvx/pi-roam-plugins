// The tool as an agent gets it: a real server and worker, with a scripted model.

import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context, type JsonObject, until, withTicks } from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationId, conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	builtInPlugin,
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import {
	type ConversationId,
	fauxAssistantMessage,
	fauxText,
	fauxToolCall,
	type Message,
	ROOT_CONVERSATION_ID,
} from "@earendil-works/pi-roam/v1/worker";
import { Plans, type Todo, TodoToolsKind } from "../contract.ts";
import { PlansDoc } from "../store.ts";
import { TODO } from "./support.ts";

const step = (content: string, status: Todo["status"] = "pending"): Todo => ({ content, status });
const FIRST = [step("Read the file", "in_progress"), step("Write the test"), step("Run it")];
const SECOND = [step("Read the file", "completed"), step("Write the test", "in_progress"), step("Run it")];
const LAST = FIRST.map(({ content }) => step(content, "completed"));

const calls = (...all: [tool: string, args: JsonObject][]) =>
	fauxAssistantMessage(
		all.map(([tool, args]) => fauxToolCall(tool, args)),
		{ stopReason: "toolUse" },
	);
const todos = (list: Todo[], title?: string) => calls(["todo_write", { todos: list, ...(title && { title }) }]);
const says = (text: string) => fauxAssistantMessage([fauxText(text)]);

describe("todo_write", () => {
	let server: TestServer;
	let h: TestHarness;
	const errors: unknown[] = [];

	before(async () => {
		server = await testServer({ plugins: [TODO, TEST_MODEL_PROVIDER] }, context);
	});
	beforeEach(async () => {
		errors.push(...(h?.errors ?? []));
		await h?.close(context);
		h = await testHarness(server, { plugins: [TODO, builtInPlugin("subagents")], settings: "agent thing" }, context);
	});
	after(async () => {
		await h?.close(context);
		await server?.close(context);
	});

	/** The plans of a conversation (the main one), as they are stored. */
	const plans = async (id: ConversationId = ROOT_CONVERSATION_ID) =>
		(await (await h.harness(context)).durable.snapshot(PlansDoc, id, context))?.plans ?? [];
	const steps = async (id?: ConversationId) => (await plans(id)).map(({ todos }) => todos);
	/** The lists that a card reads with its first answer, once the agent does not work. */
	const shown = async () => {
		const at = { session: h.session, conversation: conversationKey(ROOT_CONVERSATION_ID) };
		return h.host.root(async (ctx) => {
			const read = withTicks(await ctx.get(Plans, at), "read")!;
			const first = read.plans.value.map(({ todos }) => todos);
			// The end of a run comes a moment after its last answer.
			await until(read.working, (working) => !working, ctx);
			return first;
		}, context);
	};

	it("keeps one plan from start to end, and answers with one short line", async () => {
		h.respond([todos(FIRST, "I read, write and run."), todos(SECOND), todos(LAST), says("Done.")]);
		assert.equal((await h.ask("Go.", context)).status, "done");
		assert.deepEqual(
			h.results().map(({ text }) => text),
			["List saved: 0 of 3 done.", "List saved: 1 of 3 done.", "List saved: 3 of 3 done."],
		);
		const stored = await plans();
		assert.equal(stored.length, 1);
		assert.equal(stored[0]?.title, "I read, write and run.");
		assert.deepEqual(stored[0]?.todos, LAST);
	});

	it("refuses a bad list, and the plan stays as it was", async () => {
		h.respond([
			todos(FIRST),
			todos([step("Read the file", "in_progress"), step("Run it", "in_progress")]),
			todos([]),
			todos(Array.from({ length: 31 }, (_, at) => step(`Step ${at}`))),
			says("Done."),
		]);
		await h.ask("Go.", context);
		const [good, ...bad] = h.results();
		assert.equal(good?.isError, false);
		assert.deepEqual(
			bad.map(({ isError }) => isError),
			[true, true, true],
		);
		assert.match(bad[0]!.text, /Only one step can be in_progress/);
		assert.deepEqual(await steps(), [FIRST]);
	});

	it("keeps the plan after a restart, and the agent goes on with it", async () => {
		h.respond([todos(FIRST), says("Later.")]);
		await h.ask("Go.", context);
		await h.restart(context);
		assert.deepEqual(await steps(), [FIRST]);
		assert.deepEqual(await shown(), [FIRST]);
		h.respond([todos(SECOND), says("Done.")]);
		await h.ask("Go on.", context);
		assert.deepEqual(await steps(), [SECOND]);
	});

	it("gives the list to the agent again after a compaction, until its next call", async () => {
		const seen: string[] = [];
		const looks = (answer: ReturnType<typeof says>) => (request: { messages: readonly Message[] }) => {
			seen.push(JSON.stringify(request.messages.filter(({ role }) => role === "user")));
			return answer;
		};
		h.respond([todos(SECOND, "My plan."), looks(says("Later."))]);
		await h.ask("Go.", context);
		const conversation = (await (await h.harness(context)).durable.conversation(ROOT_CONVERSATION_ID, context))!;
		await conversation.configure({ compaction: { keepRecentTokens: 0 } }, context);
		h.respond([says("We made a plan.")]);
		const compaction = await conversation.compact(undefined, context);
		await (await h.harness(context)).durable.waitForTask(compaction, context);
		h.respond([looks(todos(LAST)), looks(says("Done."))]);
		await h.ask("Go on.", context);
		const list = "My plan.\\n[x] Read the file\\n[>] Write the test\\n[ ] Run it\\n</to-do-list>";
		assert.deepEqual(
			seen.map((messages) => messages.includes(list)),
			[false, true, false],
		);
	});

	it("gives a subagent a list of its own", async () => {
		const code = `
			const { text } = await tools.pi__subagents__tools__spawn({ name: "helper", task: "Help.", once: true });
			const { agents } = await tools.pi__subagents__tools__list({ archived: true });
			return { text, conversation: agents[0].conversation };`;
		h.respond([
			todos(FIRST),
			calls(["codemode", { code }]),
			todos([step("Look for it", "in_progress"), step("Say it")]),
			says("Found."),
			says("Done."),
		]);
		await h.ask("Go.", context);
		const { text } = h.results().at(-1)!;
		const helper = JSON.parse(text.slice(text.indexOf("{"))) as { text: string; conversation: ConversationKey };
		assert.equal(helper.text, "Found.");
		assert.deepEqual(await steps(), [FIRST]);
		assert.deepEqual(await steps(conversationId(helper.conversation)), [
			[step("Look for it", "in_progress"), step("Say it")],
		]);
	});

	it("is gone when its switch is off", async () => {
		const offered = async () => {
			let tools: string[] = [];
			h.respond([
				(request: { messages: readonly Message[] }) => {
					tools = toolsOf(request.messages);
					return says("Ok.");
				},
			]);
			await h.ask("Hi.", context);
			return tools.includes("todo_write");
		};
		assert.equal(await offered(), true);
		await switchTool(server, false);
		// The worker hears of the switch a moment later.
		let on = true;
		for (let turn = 0; turn < 20 && on; turn++) on = await offered();
		assert.equal(on, false);
		await switchTool(server, true);
	});

	it("caused no error in the server or the worker", () => {
		assert.deepEqual(server.errors, []);
		assert.deepEqual(errors, []);
	});
});

/** The tools that a request offers, from the changes in its system messages. */
function toolsOf(messages: readonly Message[]): string[] {
	const offered = new Set<string>();
	for (const message of messages) {
		if (message.role !== "system") continue;
		for (const { name } of message.toolsRemoved ?? []) offered.delete(name);
		for (const { name } of message.toolsAdded ?? []) offered.add(name);
	}
	return [...offered];
}

async function switchTool(server: TestServer, on: boolean): Promise<void> {
	const { workspace, thing } = await server.host.root(
		async (ctx) => ({
			workspace: await (await ctx.get(Things, {})).pi({}, ctx),
			thing: (await ctx.get(OneThing, { kind: TodoToolsKind.name })).thing.value,
		}),
		context,
	);
	const person = await server.client(await owner(server, context), context);
	await person.root(async (ctx) => {
		const edit = withTicks(await ctx.get(TodoToolsKind.contract, { workspace, thing: thing as never }), "edit");
		await edit!.switchTool({ tool: "todo_write", on }, ctx);
	}, context);
}
