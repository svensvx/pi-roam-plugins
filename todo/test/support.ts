// A session with a scripted model that works through a list. Each command waits until the test lets it end, so a test can
// look at the page in the middle of the work.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type JsonObject,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callsAnswer,
	ids,
	type PagePerson,
	type TestServer,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import type { Todo } from "../contract.ts";

/** The folder of this plugin. */
export const TODO = fileURLToPath(new URL("../", import.meta.url));

type C = Ctx<PiRoamPrincipal>;

/** A list from its steps: the first `done` are completed, and the next one is in progress. */
export function list(steps: readonly string[], done: number, active = true): Todo[] {
	return steps.map((content, at) => ({
		content,
		status: at < done ? "completed" : at === done && active ? "in_progress" : "pending",
	}));
}

/** An answer of the model: one message with these calls. */
export function calls(...all: readonly { readonly tool: string; readonly args: object }[]): string {
	return callsAnswer(all.map(({ tool, args }) => ({ tool, args: args as JsonObject })));
}
export const writes = (todos: readonly Todo[], title?: string) => ({
	tool: "todo_write",
	args: { ...(title === undefined ? {} : { title }), todos },
});
export const runs = (command: string) => ({ tool: "bash", args: { command: `./${command}` } });

export class Chat {
	readonly session: SessionId;
	readonly #server: TestServer;
	readonly #person: PagePerson;
	readonly #folder: string;

	private constructor(server: TestServer, person: PagePerson, folder: string, session: SessionId) {
		this.#server = server;
		this.#person = person;
		this.#folder = folder;
		this.session = session;
	}

	/** A new session in a folder with `commands`. Its model answers with `script`, one answer for each request. */
	static async start(
		server: TestServer,
		person: PagePerson,
		{
			script,
			commands = [],
			name = "To-do",
		}: { readonly script: readonly string[]; readonly commands?: readonly string[]; readonly name?: string },
	): Promise<Chat> {
		const folder = join(server.home, `work-${uuidv7()}`);
		mkdirSync(join(folder, ".ended"), { recursive: true });
		for (const command of commands) {
			const code = `#!/bin/sh\nuntil [ -e .ended/${command} ]; do sleep 0.05; done\n`;
			writeFileSync(join(folder, command), code, { mode: 0o755 });
		}
		const by = { kind: "person", person: person.person } as const;
		const root = <T>(fn: (ctx: C) => Promise<T>) => server.host.root(fn, context);
		const pi = await root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx));
		const provider = await testModelProvider(server, { workspace: pi, by: person, script }, context);
		const input = { model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
		const workspace = await root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const project = await makeWorkspace(
				things,
				Project,
				{ workspace: pi, name: "shop", input: { folder }, by },
				ctx,
			);
			const at = { workspace: project.workspace, name, input, by };
			return (await makeWorkspace(things, SessionWorkspace, at, ctx)).workspace;
		});
		return new Chat(server, person, folder, sessionOf(workspace));
	}

	/** Lets `command` end. */
	end(command: string): void {
		writeFileSync(join(this.#folder, ".ended", command), "");
	}

	async say(text: string): Promise<void> {
		await this.#main(async (main, ctx) =>
			withTicks(main, "send")!.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx),
		);
	}

	async stop(): Promise<void> {
		await this.#main(async (main, ctx) => withTicks(main, "stop")!.abort(ctx));
	}

	async #main(fn: (main: Awaited<ReturnType<typeof mainOf>>, ctx: C) => Promise<unknown>): Promise<void> {
		const client = await this.#server.client(this.#person, context);
		await client.root(async (ctx) => fn(await mainOf(this.session, ctx), ctx), context);
	}
}

async function mainOf(session: SessionId, ctx: C) {
	const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await until(things.list, (list) => list.rows.length > 0, ctx)).rows;
	const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row!)! });
	const conversation = (await until(agent.main, (key) => key !== null, ctx))!;
	return ctx.get(AgentConversation, { session, conversation });
}
