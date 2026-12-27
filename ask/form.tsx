// The form of the questions, the same in the chat and in the Inbox: the card while they are open, then the answers.

import { Text } from "@earendil-works/elanor-react";
import type { Static } from "@earendil-works/pi-roam/v1";
import { type ConversationKey, inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	type ConversationView,
	type RequestFormProps,
	slotOf,
	useHeld,
	useHost,
	useMessages,
	useRequest,
	useWatch,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";
import { QuestionCard } from "./card.tsx";
import { type Answer, isAnswered, NO_ANSWER, type Question, type Questions } from "./contract.ts";
import { Drafts } from "./draft.ts";
import styles from "./form.module.css";
import { Framed } from "./frame.tsx";
import { messages } from "./messages.ts";
import { shownLabel } from "./texts.ts";

type Props = RequestFormProps<Static<typeof Questions.input>, Static<typeof Questions.answer>>;

export function QuestionsForm(form: Props) {
	const { request, status, input, mine, compact, canAnswer, refreshing, pending, failed, answer, decline } = form;
	const { questions } = input;
	useMessageInstead(form);

	// The answers go when the page may send them: it waits for a fresh read after each change in the Inbox.
	const [ready, setReady] = useState<readonly Answer[]>();
	const send = useEffectEvent((answers: readonly Answer[]) => {
		setReady(undefined);
		void (answers.some(isAnswered) ? answer({ answers: [...answers] }) : decline());
	});
	useEffect(() => {
		if (ready !== undefined && canAnswer && !pending) send(ready);
	}, [ready, canAnswer, pending]);

	const host = useHost();
	const open = status === "open";
	useEffect(() => {
		if (!open) slotOf(host, Drafts, request).remove();
	}, [host, open, request]);

	if (open)
		return canAnswer || refreshing ? (
			<Framed inChat={compact}>
				<QuestionCard
					busy={pending || ready !== undefined}
					failed={failed}
					finish={setReady}
					inChat={compact}
					questions={questions}
					request={request}
				/>
			</Framed>
		) : null;
	// Pi Roam's own card says who answered in the place of this person.
	if (status === "resolved" && !mine) return null;
	return (
		<Framed inChat={compact}>
			<Answers questions={questions} answers={mine?.answers ?? []} />
		</Framed>
	);
}

/**
 * A message that the person sends now would wait until the questions are closed. It is their answer: the questions go,
 * and the agent reads the message at once.
 */
function useMessageInstead({ request, canAnswer, pending, failed, decline }: Props): void {
	const at = useRequest(canAnswer ? request : undefined).view?.conversation;
	const feed = useHeld(AgentConversation, at && { session: at.session, conversation: at.key as ConversationKey }, []);
	const view = useWatch(feed.kind === "ready" ? feed.held.can.read?.view : undefined) as ConversationView | null;
	const inbox = view?.docs["pi.inbox"] as { readonly items?: readonly QueuedInput[] } | undefined;
	const written = inbox?.items?.some(({ mode, entry }) => mode === "steer" && inputAuthor(entry)?.kind === "person");
	const close = useEffectEvent(() => void decline());
	useEffect(() => {
		if (written && canAnswer && !pending && !failed) close();
	}, [written, canAnswer, pending, failed]);
}

/** A message in the queue of a conversation. */
type QueuedInput = { readonly mode: string; readonly entry?: { readonly kind: string; readonly data?: unknown } };

/** Each question and what the person answered, once the questions are settled. */
function Answers({
	questions,
	answers,
}: {
	readonly questions: readonly Question[];
	readonly answers: readonly Answer[];
}) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.answers} data-ask-answers="">
			{questions.map(({ question }, index) => {
				const answer = answers[index] ?? NO_ANSWER;
				const picked = answer.selected.map((label) => shownLabel(label).label).join(", ");
				const words = [picked, answer.text.trim()].filter((each) => each !== "");
				return (
					<div key={question}>
						<Text className={styles.asked}>{question}</Text>
						<Text className={styles.answer}>{isAnswered(answer) ? words.join("\n") : t("noAnswer")}</Text>
					</div>
				);
			})}
		</div>
	);
}
