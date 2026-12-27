// A session with a scripted model that asks questions, and what a person does with them.

import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	Request,
	RequestInbox,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	type PagePerson,
	type TestServer,
	testModelProvider,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import type { ConversationView, EntryRecord } from "@earendil-works/pi-roam/v1/web";
import type { Question } from "../contract.ts";

export const ROOT = fileURLToPath(new URL("../", import.meta.url));

export const LIBRARY: Question = {
	question: "Which library should we use?",
	header: "Library",
	options: [
		{ label: "Luxon (Recommended)", description: "Small, with time zones." },
		{ label: "Day.js", description: "Very small. Time zones need a plugin." },
	],
};
export const FEATURES: Question = {
	question: "Which features do you want?",
	header: "Features",
	multiSelect: true,
	options: [
		{ label: "Search", description: "A field above the list." },
		{ label: "Export", description: "A CSV file of all rows." },
		{ label: "Dark mode", description: "Follows the system." },
	],
};
export const LAYOUT: Question = {
	question: "Which layout do you want?",
	header: "Layout",
	options: [
		{
			label: "List",
			description: "One row for each item.",
			preview: "```\n| Name    | Date   |\n| Invoice | Dec 23 |\n```",
		},
		{
			label: "Cards",
			description: "Two columns.",
			preview: "[ Invoice ] [ Receipt ]\n[ Dec 23  ] [ Dec 22  ]\n┌─────────┐ ┌─────────┐",
		},
	],
};

type C = Ctx<PiRoamPrincipal>;

/** A person at `server`, with the sessions that ask them. */
export class Person {
	readonly server: () => TestServer;
	readonly person: PagePerson;

	constructor(server: () => TestServer, person: PagePerson) {
		this.server = server;
		this.person = person;
	}

	async run<T>(fn: (ctx: C) => Promise<T>): Promise<T> {
		return (await this.server().client(this.person, context)).root(fn, context);
	}

	/** A new session whose model asks `questions` after the first message, and then says "Done.". */
	async askedBy(questions: readonly Question[], { name = "Ask", message = "Go." } = {}): Promise<SessionId> {
		const by = { kind: "person", person: this.person.person } as const;
		const root = <T>(fn: (ctx: C) => Promise<T>) => this.server().host.root(fn, context);
		const pi = await root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx));
		const script = [callAnswer("ask_user_question", { questions: questions as never }), "Done."];
		const provider = await testModelProvider(this.server(), { workspace: pi, by: this.person, script }, context);
		const input = { model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
		const session = await root(async (ctx) =>
			sessionOf(
				(await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, { workspace: pi, name, input, by }, ctx))
					.workspace,
			),
		);
		await this.say(session, message);
		return session;
	}

	async say(session: SessionId, text: string): Promise<void> {
		await this.run(async (ctx) => {
			const send = withTicks(await main(session, ctx), "send")!;
			await send.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx);
		});
	}

	async stop(session: SessionId): Promise<void> {
		await this.run(async (ctx) => withTicks(await main(session, ctx), "stop")!.abort(ctx));
	}

	/** Waits for the open questions, and gives them to `reply`. */
	async reply(reply: (request: Awaited<ReturnType<C["get"]>> & Record<string, never>, ctx: C) => Promise<unknown>) {
		await this.run(async (ctx) => {
			const inbox = await ctx.get(RequestInbox, {});
			const watching = await inbox.revision.watch(ctx);
			try {
				for (;;) {
					const revision = inbox.revision.value;
					const [row] = (await inbox.actionablePage({ limit: 10 }, ctx)).rows;
					if (row !== undefined)
						return await reply((await ctx.get(Request, { request: row.request })) as never, ctx);
					await until(inbox.revision, (now) => now !== revision, within("the questions", ctx));
				}
			} finally {
				await watching.stop();
			}
		});
	}

	waiting(): Promise<number> {
		return this.run(async (ctx) => (await ctx.get(RequestInbox, {})).count({}, ctx));
	}

	/** Waits until the model said "Done.", and gives what it read from the tool. */
	async result(session: SessionId): Promise<string> {
		const view = await this.run(async (ctx) => {
			const read = withTicks(await main(session, ctx), "read")!;
			const done = (now: unknown) => entries(now, "pi.assistant").some((entry) => textOf(entry) === "Done.");
			return until(read.view, done, within("the answer of the model", ctx));
		});
		return textOf(entries(view, "pi.tool-result").at(-1)!);
	}
}

async function main(session: SessionId, ctx: C) {
	const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent", ctx))).rows;
	const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row!)! });
	const conversation = (await until(agent.main, (key) => key !== null, within("the conversation", ctx)))!;
	return ctx.get(AgentConversation, { session, conversation });
}

function entries(view: unknown, kind: string): EntryRecord[] {
	return ((view as ConversationView | null)?.entries.filter((entry) => entry.kind === kind) ?? []) as EntryRecord[];
}

function textOf(entry: EntryRecord): string {
	const message = entry.model?.[0];
	if (message === undefined || !("content" in message) || typeof message.content === "string") return "";
	return message.content.map((part) => (part.type === "text" ? part.text : "")).join("");
}
