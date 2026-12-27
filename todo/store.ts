// Where the plans live: a document of the conversation, in the session's store. So a plan survives a restart and a
// compaction, and each subagent has plans of its own.

import type { Context, FacetHost, JsonObject, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { conversationId } from "@earendil-works/pi-roam/v1/harness";
import {
	admitBySessionAccess,
	type ConversationDocToken,
	defineDoc,
	LiveDoc,
	type Observer,
} from "@earendil-works/pi-roam/v1/worker";
import { type OpenHarness, SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { isDone, type Plan, Plans, type TodoList } from "./contract.ts";
import { todoPlugin } from "./plugin.ts";

/** A stored plan, with the run and the call that wrote it last. */
export type StoredPlan = Plan & { run: number | null; call: string };

/** The oldest plans go after this many. Their cards then show the list as it was at its start. */
const KEPT = 200;

export const PlansDoc = defineDoc<{ plans: StoredPlan[] }>({
	kind: todoPlugin.id("plans"),
	version: 1,
	scope: "conversation",
	history: "latest",
	fork: "current",
	initial: () => ({ plans: [] }),
	checkpointWhen: (_value, _ops, { deltasSinceBase }) => deltasSinceBase >= 50,
});

/** One call of the tool: its list, the task that runs it, and the run of the agent. */
export type Write = TodoList & Pick<StoredPlan, "run" | "call"> & { readonly task: string };

/** Puts a call's list into `plans`, and says if it started a plan. The same call can run again after a restart. */
export function write(plans: StoredPlan[], { title, todos, run, call, task }: Write): boolean {
	const last = plans.at(-1);
	if (last !== undefined && (last.id === task || continues(last, todos, run))) {
		Object.assign(last, { todos, run, call }, title === undefined ? {} : { title });
		return last.id === task;
	}
	plans.push({ id: task, ...(title === undefined ? {} : { title }), todos, run, call });
	if (plans.length > KEPT) plans.splice(0, plans.length - KEPT);
	return true;
}

/**
 * Whether `todos` is the next state of `plan`, or a new plan. In one run, an agent can change each step of a list that is
 * not done, and add steps to one that is done. In a later run, a list with other steps is a new plan, and a plan that was
 * done stays as it is.
 */
function continues(plan: StoredPlan, todos: TodoList["todos"], run: number | null): boolean {
	const known = new Set(plan.todos.map(({ content }) => content));
	const kept = todos.filter(({ content }) => known.has(content)).length;
	const sameRun = run !== null && plan.run === run;
	if (!isDone(plan)) return sameRun || kept > 0;
	return sameRun ? kept > 0 : kept === todos.length && isDone({ todos });
}

/** Serves `Plans` from the documents of the session. */
export function servePlans(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Plans,
		({ conversation }, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			self.retryOn(harness);
			const id = conversationId(conversation);
			// Durable observes only a document that is there. A card exists only after its call wrote one.
			const follow = <T extends JsonObject>(token: ConversationDocToken<T>) =>
				self.follow(
					harness,
					async (open: OpenHarness, observer: Observer<Readonly<T>>, context: Context) =>
						(await open.durable.observeDoc(token, id, observer, context)) ?? { value: null, detach: () => {} },
				);
			const stored = follow(PlansDoc);
			const live = follow(LiveDoc);
			return {
				plans: () =>
					self.derive([stored], ([value]) =>
						(value?.plans ?? []).map(({ id, title, todos }) => ({
							id,
							...(title === undefined ? {} : { title }),
							todos,
						})),
					),
				working: () => self.derive([live], ([value]) => value?.run !== undefined),
			};
		},
		{ admit: admitBySessionAccess(Plans) },
	);
}
