import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeEach, describe, it, type TestContext } from "node:test";
import { type Api, hasKey, KEYS } from "../keys.ts";
import { call, DEEPSEEK_KEY, fakeKeys, fakeWeb, setEnv, writeKeychain, writeLogin } from "./support.ts";

// Each API with one of its tools, and the header with the key.
const CASES = [
	["deepseek", "web_search", "authorization", "Bearer "],
	["exa", "exa_search", "x-api-key", ""],
] as const satisfies readonly (readonly [Api, string, string, string])[];
const ARGS = { query: "test" };
const empty = () => Response.json({ results: [] });

let home: string;

beforeEach(async (t) => {
	({ home } = await fakeKeys(t as TestContext));
	await writeLogin(home, {});
	await writeKeychain(home, {});
});

describe("the key of an API", () => {
	it("comes from the variable, then from the Keychain, then from the login of pi", async (t) => {
		const sent = fakeWeb(t, empty);
		for (const [api, tool, header, before] of CASES) {
			const used = async () => {
				await call(tool, ARGS);
				return sent.at(-1)?.headers.get(header)?.slice(before.length);
			};
			await writeLogin(home, { [api]: { type: "api_key", key: "from-login" } });
			assert.equal(await used(), "from-login");
			await writeKeychain(home, { [KEYS[api].keychain]: "from-keychain" });
			assert.equal(await used(), "from-keychain");
			setEnv(t, { [KEYS[api].variable]: "  from-variable  " });
			assert.equal(await used(), "from-variable");
		}
	});

	it("is the only one that is used: a key of the other API does not count", async () => {
		await writeKeychain(home, { "pi-exa-api-key": "test-key" });
		assert.deepEqual([await hasKey("deepseek"), await hasKey("exa")], [false, true]);
		await writeKeychain(home, { "pi-deepseek-api-key": "test-key" });
		assert.deepEqual([await hasKey("deepseek"), await hasKey("exa")], [true, false]);
	});

	it("is missing: the call fails without a request, and says where the key goes", async (t) => {
		const sent = fakeWeb(t, empty);
		for (const [api, tool] of CASES) {
			assert.equal(await hasKey(api), false);
			const { company, variable, keychain, page } = KEYS[api];
			await assert.rejects(call(tool, ARGS), ({ message }: Error) => {
				for (const word of [`No ${company} API key`, variable, keychain, page])
					assert.ok(message.includes(word), message);
				return true;
			});
		}
		assert.equal(sent.length, 0);
	});

	it("is never a reference of pi: the call says so, and sends nothing", async (t) => {
		const sent = fakeWeb(t, empty);
		for (const key of ["!op read op://key", "$DEEPSEEK"]) {
			await writeLogin(home, { deepseek: { type: "api_key", key } });
			assert.equal(await hasKey("deepseek"), true, "the agent has the tool, so it can say what is wrong");
			await assert.rejects(call("web_search", ARGS), /reads only a literal key/);
		}
		assert.equal(sent.length, 0);
	});

	it("is not in an error, also when the API or a broken file repeats it", async (t) => {
		await writeLogin(home, { deepseek: { type: "api_key", key: DEEPSEEK_KEY } });
		fakeWeb(t, () => Response.json({ error: { message: `Invalid ${DEEPSEEK_KEY}` } }, { status: 401 }));
		await assert.rejects(call("web_search", ARGS), /HTTP 401: Invalid \[redacted\]\./);
		await writeFile(join(home, ".pi/agent/auth.json"), `${DEEPSEEK_KEY}`);
		await assert.rejects(call("web_search", ARGS), /auth\.json is not valid JSON\.$/);
	});
});
