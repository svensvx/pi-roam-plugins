import assert from "node:assert/strict";
import { beforeEach, describe, it, type TestContext } from "node:test";
import { call, EXA_KEY, fakeKeys, fakeWeb } from "./support.ts";

const PAGE = "https://example.com/";

beforeEach((t) => fakeKeys(t as TestContext));

const empty = () => Response.json({ results: [] });

describe("exa_search", () => {
	it("sends every parameter as given, with the key of the Keychain", async (t) => {
		const sent = fakeWeb(t, empty);
		const args = {
			query: "agent frameworks",
			type: "deep",
			numResults: 3,
			category: "research paper",
			includeDomains: ["arxiv.org"],
			startPublishedDate: "2026-01-01",
			contents: { text: { maxCharacters: 1000 }, highlights: true, maxAgeHours: 0, subpages: 1 },
			outputSchema: { type: "object", properties: { answer: { type: "string" } } },
			systemPrompt: "Be short.",
		};
		await call("exa_search", args);
		assert.equal(sent[0]?.url, "https://api.exa.ai/search");
		assert.deepEqual(sent[0]?.body, args);
		assert.equal(sent[0]?.headers.get("x-api-key"), EXA_KEY);
	});

	it("leaves out empty texts", async (t) => {
		const sent = fakeWeb(t, empty);
		await call("exa_search", { query: "test", startPublishedDate: "", contents: { summary: { query: "" } } });
		assert.deepEqual(sent[0]?.body, { query: "test", contents: { summary: {} } });
	});

	it("refuses invalid arguments without a request", async (t) => {
		const sent = fakeWeb(t, empty);
		for (const args of [{ query: "" }, { query: "test", numResults: 101 }, { query: "test", type: "neural" }])
			await assert.rejects(call("exa_search", args), JSON.stringify(args));
		await assert.rejects(call("exa_contents", { urls: [] }));
		assert.equal(sent.length, 0);
	});
});

describe("exa_contents", () => {
	it("sends the page options at the top level, and gives results and statuses", async (t) => {
		const answered = { results: [{ url: PAGE, text: "Hello" }], statuses: [{ id: PAGE, status: "success" }] };
		const sent = fakeWeb(t, () => Response.json(answered));
		const { structuredOutput, output } = await call("exa_contents", { urls: [PAGE], text: true, maxAgeHours: -1 });
		assert.equal(sent[0]?.url, "https://api.exa.ai/contents");
		assert.deepEqual(sent[0]?.body, { urls: [PAGE], text: true, maxAgeHours: -1 });
		assert.deepEqual(structuredOutput, answered);
		assert.deepEqual(JSON.parse(output[0]!.text), answered);
	});
});

describe("failures", () => {
	it("gives the reason of the API without the key", async (t) => {
		const sent = fakeWeb(t, () => Response.json({ error: `Bad key ${EXA_KEY}` }, { status: 401 }));
		await assert.rejects(call("exa_search", { query: "test" }), /HTTP 401: Bad key \[redacted\]/);
		assert.equal(sent.length, 1);
		fakeWeb(t, () => new Response("<html>", { status: 502, statusText: "Bad Gateway" }));
		await assert.rejects(call("exa_search", { query: "test" }), /HTTP 502: Bad Gateway/);
		fakeWeb(t, () => Response.json({ wrong: [] }));
		await assert.rejects(call("exa_contents", { urls: [PAGE] }), /invalid payload/);
	});
});
