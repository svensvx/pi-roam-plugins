// The open questions, one at a time: the rows, the preview, the pager and the keys.

import { Notice, Text } from "@earendil-works/elanor-react";
import type { RequestId } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	type PointerEvent,
	type RefObject,
	useEffect,
	useEffectEvent,
	useId,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import styles from "./card.module.css";
import { type Answer, isAnswered, NO_ANSWER, type Question } from "./contract.ts";
import { useDraft } from "./draft.ts";
import { CheckIcon, NextIcon, PreviousIcon, ReturnIcon, UpIcon } from "./icons.tsx";
import { type Act, actOf, focusMessageBox, letterOf, placeOf } from "./keys.ts";
import { messages } from "./messages.ts";
import { Previews } from "./previews.tsx";
import { shownLabel } from "./texts.ts";

/**
 * Keys from outside the card do nothing for this long after the card came, and after each other key there: a person can
 * be in the middle of a message.
 */
const SETTLE_MS = 500;
/** The chat takes a move for a change of its layout, and goes back to its end, for this long after a new height. */
const LAID_OUT_MS = 250;

export type CardProps = {
	readonly request: RequestId;
	readonly questions: readonly Question[];
	/** In the chat, not in the Inbox. */
	readonly inChat: boolean;
	/** The answers are on their way. */
	readonly busy: boolean;
	readonly failed: boolean;
	/** Sends the answers. Without an answer to any question, it closes the questions. */
	readonly finish: (answers: readonly Answer[]) => void;
};

export function QuestionCard({ request, questions, inChat, busy, failed, finish }: CardProps) {
	const { t } = useMessages(messages);
	const title = useId();
	const root = useRef<HTMLElement>(null);
	const [{ answers, at }, setDraft] = useDraft(request, questions.length);
	const { question, options, multiSelect: multiple = false } = questions[at]!;
	const answer = answers[at]!;
	const { selected, text } = answer;
	const last = at === questions.length - 1;
	const own = options.length;

	// The row that the keys act on, and the option whose preview shows. Each question starts at its answer, else at its
	// first row.
	const [spot, setSpot] = useState<{ readonly at: number; readonly row: number; readonly option: number }>();
	const chosen = multiple ? 0 : options.findIndex(({ label }) => label === selected[0]);
	const start = chosen >= 0 ? chosen : text.trim() === "" ? 0 : own;
	const { row: active, option } = spot?.at === at ? spot : { row: start, option: Math.max(0, chosen) };
	// The option under the pointer. Only the preview follows it.
	const [pointed, setPointed] = useState<number>();
	const touched = useRef(false);

	// The focus follows the active row, but only if it was on the card.
	const follow = useRef(false);
	useLayoutEffect(() => {
		if (!follow.current) return;
		follow.current = false;
		root.current?.querySelector<HTMLElement>(`[data-ask-row="${active}"]`)?.focus();
	});
	useTopInView(root, at);
	const move = (row: number) => {
		setSpot({ at, row, option: row < own ? row : option });
		setPointed(undefined);
	};
	const turn = (to: number) => {
		if (to < 0 || to >= questions.length) return;
		setSpot(undefined);
		setPointed(undefined);
		setDraft({ answers, at: to });
	};
	const change = (next: Answer) => setDraft({ answers: answers.map((old, each) => (each === at ? next : old)), at });
	/** Keeps `next` as the answer, and shows the next question or sends all answers. */
	const goOn = (next: Answer) => {
		const all = answers.map((old, each) => (each === at ? next : old));
		setSpot(undefined);
		setPointed(undefined);
		setDraft({ answers: all, at: last ? at : at + 1 });
		if (!last) return;
		follow.current = false;
		if (inChat && !touched.current && root.current?.contains(document.activeElement)) focusMessageBox(root.current);
		finish(all);
	};
	const pick = (row: number) => {
		if (busy) return;
		const label = options[row]?.label;
		if (label === undefined) {
			// The letter of the input line stands for an answer in own words, so a selected option goes.
			if (!multiple && selected.length > 0) change({ ...answer, selected: [] });
			move(own);
			follow.current = true;
		} else if (multiple) {
			move(row);
			const on = selected.includes(label);
			change({ ...answer, selected: on ? selected.filter((each) => each !== label) : [...selected, label] });
		} else goOn({ ...answer, selected: [label] });
	};
	const next = () => {
		if (!busy && isAnswered(answer)) goOn(answer);
	};
	const act = (what: Act) => {
		if (what.kind === "move") move(what.row);
		else if (what.kind === "leave") move(own - 1);
		else if (what.kind === "pick") pick(what.row);
		else if (what.kind === "turn") turn(at + what.by);
		else next();
	};
	useKeys(root, (event, late) => {
		const form = root.current!;
		const place = placeOf(event.target, form);
		if (place === undefined || busy || (late && (place === "page" || place === "message"))) return false;
		const control = event.target as Element;
		// Skip, Next and the pager take Return and Space themselves.
		if (place === "card" && (event.key === "Enter" || event.key === " ") && control.closest("[data-ask-control]"))
			return false;
		const field = place === "own" ? (control as HTMLTextAreaElement) : undefined;
		const what = actOf(event, place, { rows: own + 1, active, multiple }, field?.selectionEnd === 0);
		if (what === undefined) return false;
		event.preventDefault();
		event.stopPropagation();
		touched.current = false;
		follow.current = place === "card" || place === "own";
		act(what);
		return true;
	});

	const hasPreviews = options.some(({ preview }) => preview !== undefined && preview.trim() !== "");
	const onPick = (row: number, clicks: number) => {
		follow.current = !touched.current;
		// The second click of a double click is not an answer to the next question.
		if (!multiple && clicks > 1) return;
		// A finger has no hover: the first tap shows the preview, the second one answers.
		if (touched.current && hasPreviews && !multiple && row !== active) move(row);
		else pick(row);
	};
	const count = selected.length + (text.trim() === "" ? 0 : 1);
	return (
		<section
			aria-busy={busy}
			aria-labelledby={title}
			className={styles.root}
			data-ask-form={inChat ? "chat" : "inbox"}
			onPointerDown={({ pointerType }) => {
				touched.current = pointerType === "touch" || pointerType === "pen";
			}}
			ref={root}
		>
			{inChat && (
				// The title of the card says it to a screen reader.
				<div aria-hidden="true" className={styles.mark}>
					<span className={styles.ring} />
					<span className={styles.needs}>{t("needsInput")}</span>
				</div>
			)}
			<div className={styles.card} data-ask-card="" data-wide={hasPreviews ? "" : undefined}>
				<Text className={styles.question} data-above={inChat || questions.length > 1 ? undefined : ""} id={title}>
					{question}
				</Text>
				<div className={styles.body} data-previews={hasPreviews ? "" : undefined}>
					{/* biome-ignore lint/a11y/useSemanticElements: a fieldset has a frame and a layout of its own. */}
					<div aria-labelledby={title} className={styles.rows} key={at} role="group">
						{options.map(({ label, description }, row) => (
							<OptionRow
								active={row === active}
								description={description}
								disabled={busy}
								key={label}
								label={label}
								multiple={multiple}
								on={selected.includes(label)}
								onPick={onPick}
								onPoint={setPointed}
								row={row}
							/>
						))}
						<div
							className={styles.row}
							data-active={active === own ? "" : undefined}
							data-kind="own"
							data-on={text.trim() !== "" && (multiple || selected.length === 0) ? "" : undefined}
						>
							<button
								aria-hidden="true"
								className={styles.lead}
								data-ask-own-letter=""
								disabled={busy}
								onClick={() => {
									pick(own);
								}}
								tabIndex={-1}
								type="button"
							>
								<Lead multiple={multiple} on={text.trim() !== ""} row={own} />
							</button>
							<textarea
								aria-label={t(noteOnly(multiple, selected) ? "note" : "own")}
								className={styles.own}
								data-ask-own=""
								data-ask-row={own}
								disabled={busy}
								maxLength={10_000}
								onChange={({ target }) => change({ ...answer, text: target.value })}
								onFocus={() => move(own)}
								placeholder={t(noteOnly(multiple, selected) ? "note" : "own")}
								rows={1}
								value={text}
							/>
							{!multiple && (
								<button
									aria-label={t("sendOwn")}
									className={styles.up}
									data-ask-control="own"
									disabled={busy || text.trim() === ""}
									onClick={next}
									type="button"
								>
									<UpIcon />
								</button>
							)}
						</div>
					</div>
					{hasPreviews && <Previews options={options} shown={pointed ?? option} />}
				</div>
				{failed && (
					<Notice.Root className={styles.failed} live={false} semantic="negative">
						<Notice.Icon />
						<Notice.Title role="alert">{t("failed")}</Notice.Title>
					</Notice.Root>
				)}
				<div className={styles.foot}>
					{questions.length > 1 && (
						<div className={styles.pager}>
							<button
								aria-label={t("previous")}
								className={styles.turn}
								data-ask-control="previous"
								disabled={busy || at === 0}
								onClick={() => turn(at - 1)}
								type="button"
							>
								<PreviousIcon />
							</button>
							<span aria-live="polite">{t("pager", at + 1, questions.length)}</span>
							<button
								aria-label={t("following")}
								className={styles.turn}
								data-ask-control="next"
								disabled={busy || last}
								onClick={() => turn(at + 1)}
								type="button"
							>
								<NextIcon />
							</button>
						</div>
					)}
					{multiple && count > 0 && (
						<span className={styles.count} data-ask-count="">
							<span>{t("count", count)}</span>
						</span>
					)}
					<button
						className={styles.skip}
						data-ask-control="skip"
						disabled={busy}
						onClick={() => goOn(NO_ANSWER)}
						type="button"
					>
						{t("skip")}
					</button>
					{multiple && (
						<button
							className={styles.next}
							data-ask-control="go"
							disabled={busy || !isAnswered(answer)}
							onClick={next}
							type="button"
						>
							{t(last ? "send" : "next")}
						</button>
					)}
				</div>
			</div>
		</section>
	);
}

/** With one option selected, the own words are a note to it. */
const noteOnly = (multiple: boolean, selected: readonly string[]) => !multiple && selected.length > 0;

function OptionRow(props: {
	readonly row: number;
	readonly label: string;
	readonly description: string;
	readonly multiple: boolean;
	readonly active: boolean;
	readonly on: boolean;
	readonly disabled: boolean;
	readonly onPick: (row: number, clicks: number) => void;
	readonly onPoint: (row: number | undefined) => void;
}) {
	const { row, description, multiple, active, on, disabled, onPick, onPoint } = props;
	const { t } = useMessages(messages);
	const { label, recommended } = shownLabel(props.label);
	const point = ({ pointerType }: PointerEvent) => pointerType === "mouse" && onPoint(row);
	return (
		<button
			{...(multiple ? { role: "checkbox", "aria-checked": on } : { "aria-pressed": on })}
			aria-keyshortcuts={`${letterOf(row)} ${row + 1}`}
			className={styles.row}
			data-active={active ? "" : undefined}
			data-ask-option={props.label}
			data-ask-row={row}
			data-on={on ? "" : undefined}
			disabled={disabled}
			onClick={({ detail }) => onPick(row, detail)}
			onPointerLeave={() => onPoint(undefined)}
			onPointerMove={point}
			tabIndex={active ? 0 : -1}
			type="button"
		>
			<span className={styles.lead}>
				<Lead multiple={multiple} on={on} row={row} />
			</span>
			<span className={styles.words}>
				<span className={styles.label}>
					{label}
					{recommended && <span className={styles.recommended}>{t("recommended")}</span>}
				</span>
				{description.trim() !== "" && <span className={styles.description}>{description}</span>}
			</span>
			{!multiple && (
				<span aria-hidden="true" className={styles.return}>
					<ReturnIcon />
				</span>
			)}
		</button>
	);
}

/** What stands before a row: its letter, or a checkbox. */
function Lead({ row, multiple, on }: { readonly row: number; readonly multiple: boolean; readonly on: boolean }) {
	return multiple ? (
		<span aria-hidden="true" className={styles.box}>
			{on && <CheckIcon />}
		</span>
	) : (
		<span aria-hidden="true" className={styles.letter}>
			{letterOf(row)}
		</span>
	);
}

/**
 * The chat stays at its end. On a phone, a question with previews can be higher than the chat, and its first lines would
 * be out of view. So such a question starts at the top of the chat.
 */
function useTopInView(root: RefObject<HTMLElement | null>, at: number): void {
	// biome-ignore lint/correctness/useExhaustiveDependencies: again for each question.
	useEffect(() => {
		const show = () => {
			const card = root.current;
			let scroller = card?.parentElement;
			while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY))
				scroller = scroller.parentElement;
			if (card && scroller && card.getBoundingClientRect().top < scroller.getBoundingClientRect().top)
				card.scrollIntoView({ block: "start" });
		};
		const timer = setTimeout(show, LAID_OUT_MS);
		return () => clearTimeout(timer);
	}, [root, at]);
}

/**
 * The keys of the card, also while the focus is nowhere or in the empty message box (`placeOf`). It listens before the
 * message box does. `onKey` says whether the card took the key. `late`: see `SETTLE_MS`.
 */
function useKeys(root: RefObject<HTMLElement | null>, onKey: (event: KeyboardEvent, late: boolean) => boolean): void {
	const since = useRef(0);
	const handle = useEffectEvent((event: KeyboardEvent) => {
		if (root.current !== null && !onKey(event, event.timeStamp - since.current < SETTLE_MS))
			since.current = event.timeStamp;
	});
	useEffect(() => {
		since.current = performance.now();
		const listen = (event: KeyboardEvent) => handle(event);
		document.addEventListener("keydown", listen, { capture: true });
		return () => document.removeEventListener("keydown", listen, { capture: true });
	}, []);
}
