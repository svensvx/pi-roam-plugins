import assert from "node:assert/strict";
import { beforeEach, describe, it, type TestContext } from "node:test";
import { call, DEEPSEEK_KEY, fakeKeys, fakeWeb } from "./support.ts";

const PAGE = "https://example.com/";

beforeEach((t) => fakeKeys(t as TestContext));

const empty = () => Response.json({ results: [] });

describe("web_search", () => {
	it("asks for five results without page content, with the key of the pi login", async (t) => {
		const sent = fakeWeb(t, empty);
		const { structuredOutput, output } = await call("web_search", { query: "Unfashionable blog" });
		assert.equal(sent[0]?.url, "https://api.deepseek.com/v1/tools/search");
		assert.deepEqual(sent[0]?.body, { query: "Unfashionable blog", count: 5, need_content: false });
		assert.equal(sent[0]?.headers.get("authorization"), `Bearer ${DEEPSEEK_KEY}`);
		assert.deepEqual(JSON.parse(output[0]!.text), structuredOutput);
	});

	it("passes every parameter and the operators unchanged", async (t) => {
		const sent = fakeWeb(t, empty);
		const args = {
			query: 'AI site:github.com OR site:huggingface.co -site:example.com -ads -"release notes" "agent" lang:en after:2026',
			count: 50,
			ori_question: "What changed in AI agents?",
			localization: "2001:db8::1",
			need_content: true,
		};
		await call("web_search", args);
		await call("web_search", { query: "🧠".repeat(128), ori_question: null, localization: "" });
		assert.deepEqual(sent[0]?.body, args);
		assert.deepEqual(sent[1]?.body, {
			query: "🧠".repeat(128),
			ori_question: null,
			localization: "",
			count: 5,
			need_content: false,
		});
	});

	it("refuses invalid arguments without a request", async (t) => {
		const sent = fakeWeb(t, empty);
		for (const args of [
			{ query: " " },
			{ query: "x".repeat(129) },
			{ query: "test", ori_question: " " },
			{ query: "test", count: 0 },
			{ query: "test", count: 51 },
			{ query: "test", count: 2.5 },
			{ query: "test", localization: "IT" },
		])
			await assert.rejects(call("web_search", args), JSON.stringify(args));
		assert.equal(sent.length, 0);
	});

	it("keeps every field of a result", async (t) => {
		const results = [{ url: PAGE, title: "Example", date: null, authority: -1, rerank_score: 0.8, content: "Full" }];
		fakeWeb(t, () => Response.json({ results }));
		const { structuredOutput } = await call("web_search", { query: "test", need_content: true });
		assert.deepEqual((structuredOutput as { results: unknown }).results, results);
	});
});

describe("web_fetch", () => {
	it("gives the title, the URL and the Markdown", async (t) => {
		const sent = fakeWeb(t, () => Response.json({ title: "About", content: "# Hello\n\nArticle" }));
		const { output } = await call("web_fetch", { url: PAGE });
		assert.deepEqual(sent[0]?.body, { url: PAGE });
		assert.equal(output[0]?.text, `Title: About\nURL: ${PAGE}\nProvider: DeepSeek\n\n# Hello\n\nArticle`);
	});

	it("refuses an invalid URL without a request", async (t) => {
		const sent = fakeWeb(t, empty);
		for (const url of ["not-a-url", "file:///etc/passwd", "https://user:pass@example.com", PAGE + "a".repeat(8192)])
			await assert.rejects(call("web_fetch", { url }), url.slice(0, 40));
		assert.equal(sent.length, 0);
	});

	it("reports an empty page, invalid JSON and a wrong payload", async (t) => {
		fakeWeb(t, () => Response.json({ title: "", content: " " }));
		await assert.rejects(call("web_fetch", { url: PAGE }), /no usable page content/);
		fakeWeb(t, () => new Response("not JSON"));
		await assert.rejects(call("web_fetch", { url: PAGE }), /invalid JSON/);
		fakeWeb(t, () => Response.json({ wrong: [] }));
		await assert.rejects(call("web_search", { query: "test" }), /invalid results payload/);
	});
});

describe("failures", () => {
	it("does not retry a refusal, and says what a 404 means", async (t) => {
		for (const status of [400, 401, 402, 403, 404]) {
			const sent = fakeWeb(t, () => Response.json({ error: { message: "Unsuccessful fetch" } }, { status }));
			await assert.rejects(call("web_fetch", { url: PAGE }), new RegExp(`HTTP ${status}: Unsuccessful fetch`));
			assert.equal(sent.length, 1);
		}
		await assert.rejects(call("web_fetch", { url: PAGE }), /does not prove that the origin returned 404/);
	});

	it("retries a temporary failure once", async (t) => {
		const busy = (status: number) => new Response("<html>Busy</html>", { status, headers: { "Retry-After": "0" } });
		for (const status of [408, 429, 500, 504]) {
			const sent = fakeWeb(t, (index) => (index === 0 ? busy(status) : empty()));
			await call("web_search", { query: "test" });
			assert.equal(sent.length, 2);
		}
		const sent = fakeWeb(t, () => busy(503));
		await assert.rejects(call("web_search", { query: "test" }), (error: Error) => {
			assert.match(error.message, /HTTP 503/);
			assert.doesNotMatch(error.message, /html/);
			return true;
		});
		assert.equal(sent.length, 2);
	});

	it("does not retry before the time that the server asks for", async (t) => {
		for (const after of ["60", new Date(Date.now() + 60_000).toUTCString(), "soon"]) {
			const sent = fakeWeb(t, () => new Response("", { status: 429, headers: { "Retry-After": after } }));
			await assert.rejects(call("web_search", { query: "test" }), /HTTP 429/);
			assert.equal(sent.length, 1, after);
		}
	});

	it("stops when the call is cancelled, also between two attempts", async (t) => {
		const sent = fakeWeb(t, empty);
		await assert.rejects(call("web_search", { query: "test" }, AbortSignal.abort()));
		assert.equal(sent.length, 0);
		const stop = new AbortController();
		const between = fakeWeb(t, () => {
			stop.abort();
			return new Response("", { status: 503 });
		});
		await assert.rejects(call("web_search", { query: "test" }, stop.signal));
		assert.equal(between.length, 1);
	});

	it("gives up after 60 seconds", async (t) => {
		fakeWeb(t, empty);
		const timeout = t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort(new Error("Timed out")));
		await assert.rejects(call("web_search", { query: "test" }), /Timed out/);
		assert.deepEqual(timeout.mock.calls[0]?.arguments, [60_000]);
	});
});
