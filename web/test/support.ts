// A fake web for the tests: test keys, a recorded `fetch` and a direct tool call. No test sends a request to an API.

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { BACKGROUND_CONTEXT, checkValue, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { webFetch, webSearch } from "../deepseek.ts";
import { exaContents, exaSearch } from "../exa.ts";

export const DEEPSEEK_KEY = "test-deepseek-key";
export const EXA_KEY = "test-exa-key";

const TOOLS = { web_search: webSearch, web_fetch: webFetch, exa_search: exaSearch, exa_contents: exaContents };

/** A test, or whatever else runs `fn` at its end. */
type Cleanup = { after(fn: () => unknown): void };

/** One request that a tool sent. */
export type Sent = { readonly url: string; readonly body: unknown; readonly headers: Headers };

/** Sets environment variables until the test ends. `undefined` removes a variable. */
export function setEnv(t: Cleanup, values: Readonly<Record<string, string | undefined>>): void {
	for (const [name, value] of Object.entries(values)) {
		const before = process.env[name];
		const set = (to: string | undefined) => {
			if (to === undefined) delete process.env[name];
			else process.env[name] = to;
		};
		set(value);
		t.after(() => set(before));
	}
}

/** A home folder with the login file of pi, and a `security` command that knows one Keychain item. */
export async function fakeKeys(t: Cleanup): Promise<{ readonly home: string }> {
	const home = await mkdtemp(join(tmpdir(), "pi-roam-web-test-"));
	t.after(() => rm(home, { recursive: true, force: true }));
	await mkdir(join(home, ".pi/agent"), { recursive: true });
	await writeLogin(home, { deepseek: { type: "api_key", key: DEEPSEEK_KEY } });
	await writeKeychain(home, { "pi-exa-api-key": EXA_KEY });
	setEnv(t, {
		HOME: home,
		PATH: `${home}:${process.env.PATH}`,
		DEEPSEEK_API_KEY: undefined,
		EXA_API_KEY: undefined,
	});
	return { home };
}

/** A `security` command that knows only these items. */
export async function writeKeychain(home: string, items: Readonly<Record<string, string>>): Promise<void> {
	const known = Object.entries(items).map(
		([service, key]) => `[ "$1 $2 $3 $4 $6" = "find-generic-password -s ${service} -a -w" ] && echo ${key} && exit`,
	);
	await writeFile(join(home, "security"), `${["#!/bin/sh", ...known, "exit 44"].join("\n")}\n`, { mode: 0o755 });
}

export async function writeLogin(home: string, login: object): Promise<void> {
	await writeFile(join(home, ".pi/agent/auth.json"), JSON.stringify(login));
}

/** Answers each request to the two APIs with `respond`, and records it. Other requests go through. */
export function fakeWeb(t: TestContext, respond: (index: number) => Response | Promise<Response>): readonly Sent[] {
	const sent: Sent[] = [];
	const real = globalThis.fetch;
	t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
		const url = input instanceof Request ? input.url : String(input);
		if (!/^https:\/\/api\.(deepseek\.com|exa\.ai)\//.test(url)) return real(input, init);
		init?.signal?.throwIfAborted();
		sent.push({ url, body: JSON.parse(String(init?.body)), headers: new Headers(init?.headers) });
		return respond(sent.length - 1);
	});
	return sent;
}

/** Calls a tool as the harness does: the arguments are checked first. */
export async function call(name: keyof typeof TOOLS, args: unknown, signal?: AbortSignal) {
	const tool = TOOLS[name];
	const problem = checkValue(tool.parameters as never, args);
	if (problem !== undefined) throw new Error(`Invalid arguments: ${problem}`);
	const context = signal === undefined ? BACKGROUND_CONTEXT : withAbortSignal(signal, BACKGROUND_CONTEXT);
	const result = await tool.execute(args as never, { env: undefined, diagnostic() {} } as never, context);
	return result as { readonly output: readonly { readonly text: string }[]; readonly structuredOutput: unknown };
}
