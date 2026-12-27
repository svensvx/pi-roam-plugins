// The questions on a real server with a real session: what the model gets for each thing that a person can do.

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { owner, TEST_MODEL_PROVIDER, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { type Answer, NO_ANSWER, Questions } from "../contract.ts";
import { FEATURES, LIBRARY, Person, ROOT } from "./support.ts";

const answer = (...answers: Answer[]) => ({ answer: { answers } });
const selected = (...labels: string[]): Answer => ({ selected: labels, text: "" });

describe("ask_user_question", () => {
	let server: TestServer;
	let person: Person;

	before(async () => {
		server = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
		person = new Person(() => server, await owner(server, context));
	});
	after(() => server?.close(context));

	it("gives the model the options and the words of the person", async () => {
		const session = await person.askedBy([LIBRARY, FEATURES]);
		await person.reply((request, ctx) =>
			request.answer(answer({ selected: ["Day.js"], text: " Pin it. " }, selected("Search", "Export")), ctx),
		);
		assert.equal(
			await person.result(session),
			[
				"The user answered.",
				'"Which library should we use?"\n- Selected: Day.js\n- In the user\'s words: Pin it.',
				'"Which features do you want?"\n- Selected: Search\n- Selected: Export',
			].join("\n\n"),
		);
		assert.equal(await person.waiting(), 0);
	});

	it("says which question has no answer", async () => {
		const session = await person.askedBy([LIBRARY, FEATURES]);
		await person.reply((request, ctx) => request.answer(answer({ selected: [], text: "None" }, NO_ANSWER), ctx));
		const result = await person.result(session);
		assert.match(result, /- In the user's words: None\n/);
		assert.match(result, /"Which features do you want\?"\n- No answer$/);
	});

	it("tells the model when the person skips the questions", async () => {
		const session = await person.askedBy([LIBRARY]);
		await person.reply((request, ctx) => request.decline({}, ctx));
		assert.match(await person.result(session), /^The user closed the questions without an answer/);
	});

	it("closes the questions when the person stops the run", async () => {
		const session = await person.askedBy([LIBRARY]);
		await person.reply(async () => {});
		assert.equal(await person.waiting(), 1);
		await person.stop(session);
		for (let tries = 0; tries < 50 && (await person.waiting()) > 0; tries++) await sleep(100);
		assert.equal(await person.waiting(), 0);
	});

	it("takes the answer after a restart", async () => {
		const session = await person.askedBy([LIBRARY]);
		await person.reply(async () => {});
		server = await server.restart(context);
		await person.reply((request, ctx) => request.answer(answer(selected("Day.js")), ctx));
		assert.match(await person.result(session), /- Selected: Day\.js$/);
	});

	it("caused no error in the server or the worker", () => assert.deepEqual(server.errors, []));
});

describe("an answer", () => {
	const input = { questions: [LIBRARY, FEATURES] };
	const check = (...answers: Answer[]) => Questions.validateAnswer(input as never, { answers } as never);

	it("needs one entry for each question, and at least one answer", () => {
		check(selected("Day.js"), NO_ANSWER);
		assert.throws(() => check(selected("Day.js")), /One answer for each question/);
		assert.throws(() => check(NO_ANSWER, { selected: [], text: "  " }), /at least one question/);
	});

	it("has only options of its question, and one without multiSelect", () => {
		assert.throws(() => check(selected("Moment"), NO_ANSWER), /Select only options/);
		assert.throws(() => check(selected("Luxon (Recommended)", "Day.js"), NO_ANSWER), /one option only/);
	});
});
