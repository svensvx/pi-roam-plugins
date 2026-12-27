// The list that an agent keeps, how the page reads it, and the switch of the tool.

import {
	arr,
	bool,
	described,
	obj,
	oneOf,
	opt,
	Session,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey, toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { todoPlugin } from "./plugin.ts";

export { messages } from "./messages.ts";

/** The tools that Settings can switch off. A change needs the kind's next version: see `docs/harness.md` of pi-roam. */
export const TODO_SWITCHES = ["todo_write"] as const;

export const TodoToolsKind = todoPlugin.thing("tools", toolSwitches(TODO_SWITCHES, "To-do list"));

export const Todo = obj({
	content: described(
		str({ min: 1, max: 300 }),
		'The step in a few words, such as "Read the latest commit". Plain text.',
	),
	status: oneOf("pending", "in_progress", "completed"),
});
export type Todo = Static<typeof Todo>;

/** The parameters of `todo_write`. */
export const TodoList = obj({
	title: opt(
		described(
			str({ min: 1, max: 300 }),
			"One short sentence about the plan, above the steps. It stays until you change it.",
		),
	),
	todos: described(arr(Todo, { min: 1, max: 30 }), "The complete list, each time: 1 to 30 steps in their order."),
});
export type TodoList = Static<typeof TodoList>;

/** A plan as its card shows it. */
export const Plan = obj({ id: str(), title: opt(str()), todos: arr(Todo) });
export type Plan = Static<typeof Plan>;

/** What a call keeps in its details if it started a plan: the plan, and the conversation that has it. */
export const Started = obj({ plan: str(), conversation: ConversationKey });
export type Started = Static<typeof Started>;

/**
 * The plans of one conversation, oldest first, live from the session's worker. `working`: the agent works now. The tick
 * has the name of the agent's own, so who can read the chat can read the plans.
 */
export const Plans = todoPlugin.remote("plans", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { plans: arr(Plan), working: bool() },
	ticks: { read: { gives: ["plans", "working"] } },
});

export function isDone({ todos }: Pick<Plan, "todos">): boolean {
	return todos.every(({ status }) => status === "completed");
}
