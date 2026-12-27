// When a call changes the card of a plan, and when it makes a new one.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Todo } from "../contract.ts";
import { type StoredPlan, write } from "../store.ts";

/** A list from one word for each step: `Read+` is completed, `Read>` is in progress, `Read` is open. */
function list(steps: string): Todo[] {
	return steps.split(" ").map((step) => ({
		content: step.replace(/[+>]$/, ""),
		status: step.endsWith("+") ? "completed" : step.endsWith(">") ? "in_progress" : "pending",
	}));
}

/** Writes lists in turn, each as `[run, steps]`, and gives the plans at the end as their steps. */
function plans(...calls: readonly (readonly [number | null, string])[]): string[] {
	const stored: StoredPlan[] = [];
	for (const [at, [run, steps]] of calls.entries())
		write(stored, { todos: list(steps), run, call: `call-${at}`, task: String(at) });
	const mark = { pending: "", in_progress: ">", completed: "+" };
	return stored.map(({ todos }) => todos.map(({ content, status }) => content + mark[status]).join(" "));
}

describe("a list from the agent", () => {
	it("changes the plan while it goes on, also with other steps", () => {
		assert.deepEqual(plans([1, "Read> Build Test"], [1, "Read+ Build> Test"]), ["Read+ Build> Test"]);
		assert.deepEqual(plans([1, "Read> Build"], [1, "Look> Write"]), ["Look> Write"]);
		assert.deepEqual(plans([1, "Read+ Build+"], [1, "Read+ Build+ Test>"]), ["Read+ Build+ Test>"]);
	});

	it("goes on with an open plan in a later run", () => {
		assert.deepEqual(plans([1, "Read+ Build>"], [2, "Read+ Build+"]), ["Read+ Build+"]);
		assert.deepEqual(plans([null, "Read+ Build>"], [null, "Read+ Build+"]), ["Read+ Build+"]);
	});

	it("is a new plan after the end of the last one, or with other steps in a later run", () => {
		assert.deepEqual(plans([1, "Read+ Build+"], [1, "Look> Write"]), ["Read+ Build+", "Look> Write"]);
		assert.deepEqual(plans([1, "Read+ Build+"], [2, "Read> Build"]), ["Read+ Build+", "Read> Build"]);
		assert.deepEqual(plans([1, "Read+ Build>"], [2, "Look> Write"]), ["Read+ Build>", "Look> Write"]);
	});

	it("keeps a finished plan if the agent sends it once more", () => {
		assert.deepEqual(plans([1, "Read+ Build+"], [2, "Read+ Build+"]), ["Read+ Build+"]);
	});

	it("keeps the title until a call gives another one", () => {
		const stored: StoredPlan[] = [];
		const call = { run: 1, call: "call", todos: list("Read> Build") };
		write(stored, { ...call, title: "First", task: "1" });
		write(stored, { ...call, task: "2" });
		assert.equal(stored[0]?.title, "First");
		write(stored, { ...call, title: "Second", task: "3" });
		assert.equal(stored[0]?.title, "Second");
	});

	it("still starts its plan when the same call runs again after a restart", () => {
		const stored: StoredPlan[] = [];
		const call = { run: 1, call: "call", todos: list("Read> Build"), task: "1" };
		assert.equal(write(stored, call), true);
		assert.equal(write(stored, call), true);
		assert.equal(write(stored, { ...call, task: "2" }), false);
		assert.equal(stored.length, 1);
	});
});
