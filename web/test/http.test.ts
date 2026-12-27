import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { beforeEach, describe, it, type TestContext } from "node:test";
import { call, fakeKeys, fakeWeb } from "./support.ts";

// One tool of each API: both send their requests the same way.
const CALLS = [
	["web_search", "api.deepseek.com"],
	["exa_search", "api.exa.ai"],
] as const;
const ARGS = { query: "test" };

beforeEach((t) => fakeKeys(t as TestContext));

/** The error of Node's `fetch` when no address of a host answers in time. */
function silent(): never {
	const cause = Object.assign(new Error("Connect Timeout Error"), { code: "UND_ERR_CONNECT_TIMEOUT" });
	throw new TypeError("fetch failed", { cause });
}

/** A local server on a free port. Without the address, another server can have the same port on 127.0.0.1. */
async function serve(listener?: RequestListener) {
	const server = createServer(listener).listen(0, "127.0.0.1");
	await once(server, "listening");
	const close = () => new Promise((done) => server.close(done));
	return { port: (server.address() as AddressInfo).port, close };
}

describe("a request without an answer", () => {
	it("gets a second try when no connection was made", async (t) => {
		const { port, close } = await serve();
		await close();
		const failures = {
			silent,
			refused: () => fetch(`http://127.0.0.1:${port}/`),
			"refused by each address": () => fetch(`http://localhost:${port}/`),
			"unknown host": () => fetch("http://nothing.invalid/"),
		};
		for (const [name] of CALLS)
			for (const [failure, fail] of Object.entries(failures)) {
				const sent = fakeWeb(t, (index) => (index === 0 ? fail() : Response.json({ results: [] })));
				await call(name, ARGS);
				assert.equal(sent.length, 2, `${name}: ${failure}`);
			}
	});

	it("fails after the second try, with the host and the reason", async (t) => {
		for (const [name, host] of CALLS) {
			const sent = fakeWeb(t, silent);
			await assert.rejects(call(name, ARGS), { message: `No answer from ${host}: Connect Timeout Error` });
			assert.equal(sent.length, 2);
		}
	});

	it("gets no second try when the API can have it already", async (t) => {
		const { port, close } = await serve((request) => request.socket.destroy());
		t.after(close);
		for (const [name, host] of CALLS) {
			const sent = fakeWeb(t, () => fetch(`http://127.0.0.1:${port}/`, { method: "POST", body: "{}" }));
			await assert.rejects(call(name, ARGS), { message: `No answer from ${host}: other side closed` });
			assert.equal(sent.length, 1);
		}
	});

	it("gets no second try when the call is cancelled", async (t) => {
		for (const [name] of CALLS) {
			const stop = new AbortController();
			const sent = fakeWeb(t, () => {
				stop.abort();
				return silent();
			});
			await assert.rejects(call(name, ARGS, stop.signal), { name: "AbortError" });
			assert.equal(sent.length, 1);
		}
	});
});
