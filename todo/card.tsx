// The card of a plan. It stands in the chat where the agent made the plan, and it follows the plan live.

import { ScrollArea } from "@earendil-works/elanor-react";
import { checkValue } from "@earendil-works/pi-roam/v1";
import { useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ToolCall } from "@earendil-works/pi-roam/v1/web/transcript";
import { useLayoutEffect, useRef } from "react";
import styles from "./card.module.css";
import { Plans, Started, type Todo, TodoList } from "./contract.ts";
import { messages } from "./messages.ts";

const READ = ["plans", "working"] as const;

/** The plan that `call` started; none for a call that changed a plan, or failed. */
export function startedBy({ details }: Pick<ToolCall, "details">): Started | undefined {
	return checkValue(Started, details) === undefined ? (details as Started) : undefined;
}

export function PlanCard({ call }: { readonly call: ToolCall }) {
	const { t } = useMessages(messages);
	const started = startedBy(call);
	const hold = useHeld(Plans, started && { session: call.session, conversation: started.conversation }, READ);
	const live = hold.kind === "ready" ? hold.held.data : undefined;
	const at = live?.plans.findIndex(({ id }) => id === started?.plan) ?? -1;
	// Without the live plan, the card shows the list as the call wrote it.
	const plan = live?.plans[at] ?? writtenBy(call);
	if (plan === undefined) return null;
	// Only the newest plan can be the one that the agent works on.
	const working = live?.working === true && at === live.plans.length - 1;
	return (
		<section
			aria-label={t("kindTitle")}
			className={styles.card}
			// The list of the call can be old. It keeps the room, and shows only if the plan does not come.
			data-todo-loading={hold.kind === "loading" ? "" : undefined}
			data-todo-card=""
			data-todo-working={working ? "" : undefined}
			// The first live list shows at once. Only a later change moves.
			key={live === undefined ? "written" : "live"}
		>
			{plan.title === undefined ? null : <p className={styles.title}>{plan.title}</p>}
			<Steps todos={plan.todos} />
		</section>
	);
}

/** The steps. A long list scrolls inside the card, and follows the step in progress. */
function Steps({ todos }: { readonly todos: readonly Todo[] }) {
	const { t } = useMessages(messages);
	const viewport = useRef<HTMLDivElement>(null);
	const current = todos.findIndex(({ status }) => status === "in_progress");
	const shown = useRef(false);
	useLayoutEffect(() => {
		const box = viewport.current;
		const step = box?.querySelectorAll("li")[current];
		if (box && step) {
			const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
			const top = step.offsetTop - (box.clientHeight - step.offsetHeight) / 2;
			box.scrollTo({ top, behavior: shown.current && !calm ? "smooth" : "instant" });
		}
		shown.current = true;
	}, [current]);
	return (
		<ScrollArea.Root>
			<ScrollArea.Viewport aria-label={t("kindTitle")} className={styles.viewport} fade ref={viewport}>
				<ScrollArea.Content className={styles.content}>
					<ol className={styles.steps}>
						{todos.map(({ content, status }, index) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: a step is its place in the list, and two can have the same words.
							<li className={styles.step} data-todo-status={status} key={index}>
								<Mark />
								<span className={styles.status}>{`${t(status)}: `}</span>
								<span className={styles.words}>{content}</span>
							</li>
						))}
					</ol>
				</ScrollArea.Content>
			</ScrollArea.Viewport>
			<ScrollArea.Scrollbar visibility="scrolling">
				<ScrollArea.Thumb />
			</ScrollArea.Scrollbar>
		</ScrollArea.Root>
	);
}

/** The three marks of a step, one on the other. The style shows the one of the step's status. */
function Mark() {
	return (
		<span className={styles.mark}>
			<svg aria-hidden="true" className={styles.open} viewBox="0 0 16 16">
				<circle cx="8" cy="8" r="6.4" />
			</svg>
			<span className={styles.ring} />
			<svg aria-hidden="true" className={styles.done} viewBox="0 0 16 16">
				<circle cx="8" cy="8" r="7" />
				<path d="M4.9 8.5 7.2 10.9 11.1 5.4" />
			</svg>
		</span>
	);
}

/** The list in the arguments of `call`. The model wrote them, so their form is checked. */
export function writtenBy({ args }: ToolCall): TodoList | undefined {
	return args.kind === "object" && checkValue(TodoList, args.value) === undefined
		? (args.value as TodoList)
		: undefined;
}
