// `todo_write`: the agent sends its complete list each time. The list goes into the conversation's store, and the card of
// the plan shows it. The answer is one short line, because an agent calls this tool often.

import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { GenerationTask, hook, LiveDoc, type Message } from "@earendil-works/pi-roam/v1/worker";
import { defineTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { isDone, type Plan, type Started, type TODO_SWITCHES, TodoList } from "./contract.ts";
import { PlansDoc, write } from "./store.ts";

const NAME = "todo_write" satisfies (typeof TODO_SWITCHES)[number];

export const todoWrite = defineTool({
	name: NAME,
	direct: true,
	callers: ["model"],
	replay: "safe",
	description: `Keeps the list of your steps. The user sees it as a card in the chat that changes while you work.
- Use it for work with 3 or more steps, or when the user asks for a list. Do not use it for a question or for one small step.
- Send the complete list each time: it replaces the one before. Keep the words of a step, and change its status.
- One step at most is in_progress: the one you work on now. Set it before you start the step.
- Set a step to completed at once when it ends, not several together at the end. Send this call in the same message as the first call of the next step.
- Do not repeat the list in your text.
- Do not end your work with open steps. If one stays open, say why.`,
	parameters: TodoList,
	execute: async ({ title, todos }, api, context) => {
		if (todos.filter(({ status }) => status === "in_progress").length > 1)
			throw new Error("Only one step can be in_progress. The list did not change: send it again.");
		const task = String(api.taskId);
		const run = (await api.snapshot(LiveDoc, api.conversationId, context))?.run?.first ?? null;
		const started = await api.commit(
			async (tx) =>
				write((await tx.doc(PlansDoc, api.conversationId)).plans, { title, todos, run, call: api.callId, task }),
			context,
		);
		const done = todos.filter(({ status }) => status === "completed").length;
		return {
			output: [{ type: "text", text: `List saved: ${done} of ${todos.length} done.` }],
			...(started && {
				details: { plan: task, conversation: conversationKey(api.conversationId) } satisfies Started,
			}),
		};
	},
});

/**
 * After a compaction or a handoff, the calls that made the list are no longer in the agent's context. Until the next
 * call, each request then has the list below its first message.
 */
export const recall = hook(GenerationTask, {
	beforeRequest: async ({ messages }, api, context) => {
		const plan = (await api.snapshot(PlansDoc, api.conversationId, context))?.plans.at(-1);
		if (plan === undefined || isDone(plan) || messages.some((message) => made(message, plan.call))) return undefined;
		const at = messages.findIndex(({ role }) => role === "user");
		const first = messages[at];
		if (first?.role !== "user") return undefined;
		const content =
			typeof first.content === "string" ? [{ type: "text" as const, text: first.content }] : first.content;
		return {
			messages: messages.with(at, { ...first, content: [...content, { type: "text", text: listText(plan) }] }),
		};
	},
});

function made(message: Message, call: string): boolean {
	return message.role === "assistant" && message.content.some((part) => part.type === "toolCall" && part.id === call);
}

const BOXES = { pending: "[ ]", in_progress: "[>]", completed: "[x]" } as const;

function listText({ title, todos }: Plan): string {
	const steps = todos.map(({ content, status }) => `${BOXES[status]} ${content}`);
	return [
		"<to-do-list>",
		`Your list from ${NAME}, as it is now ([x] completed, [>] in_progress, [ ] pending):`,
		...(title === undefined ? [] : [title]),
		...steps,
		"</to-do-list>",
	].join("\n");
}
