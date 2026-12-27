// What a key does in the card, and which card a key is for.

/** Where the keyboard is: on the card, in its input line, in the empty message box of its chat, or nowhere. */
export type Place = "card" | "own" | "message" | "page";

export type Act =
	/** Make this row the active one. */
	| { readonly kind: "move"; readonly row: number }
	/** Answer with this row, or tick it. */
	| { readonly kind: "pick"; readonly row: number }
	/** Show the question before or after this one. */
	| { readonly kind: "turn"; readonly by: -1 | 1 }
	/** Take the answer and go on. */
	| { readonly kind: "next" }
	/** Leave the input line. */
	| { readonly kind: "leave" };

export type Card = {
	/** The number of rows, with the input line as the last one. */
	readonly rows: number;
	readonly active: number;
	readonly multiple: boolean;
};

export type Key = Pick<
	KeyboardEvent,
	"key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "repeat" | "isComposing" | "keyCode"
>;

/** What `key` does at `place`. `atStart`: the cursor of the input line is before its first character. */
export function actOf(key: Key, place: Place, { rows, active, multiple }: Card, atStart = false): Act | undefined {
	// A key of an input method (Japanese, an accent) is not a key of the card.
	if (key.isComposing || key.keyCode === 229) return undefined;
	if (place === "own") {
		if (key.key === "Enter" && !key.shiftKey && !key.altKey) return key.repeat ? undefined : { kind: "next" };
		if (key.key === "Escape") return { kind: "leave" };
		const up = key.key === "ArrowUp" && atStart && !key.shiftKey && !key.metaKey && !key.altKey;
		return up ? { kind: "move", row: rows - 2 } : undefined;
	}
	if (key.altKey || key.ctrlKey || key.metaKey) return undefined;
	if (key.key === "ArrowUp") return { kind: "move", row: Math.max(0, active - 1) };
	if (key.key === "ArrowDown") return { kind: "move", row: Math.min(rows - 1, active + 1) };
	// A key that is held down must not answer the next question too.
	if (key.repeat) return undefined;
	if (key.key === "Enter") return multiple ? { kind: "next" } : { kind: "pick", row: active };
	// In the message box, all other keys are the start of a message.
	if (place === "message") return undefined;
	if (key.key === "ArrowLeft") return { kind: "turn", by: -1 };
	if (key.key === "ArrowRight") return { kind: "turn", by: 1 };
	// With the focus nowhere, Space scrolls the chat.
	if (key.key === " ") return place === "card" ? { kind: "pick", row: active } : undefined;
	const row = /^[a-z]$/i.test(key.key)
		? key.key.toLowerCase().charCodeAt(0) - 97
		: /^[1-9]$/.test(key.key)
			? Number(key.key) - 1
			: -1;
	return row >= 0 && row < rows ? { kind: "pick", row } : undefined;
}

/** The letter of a row. */
export const letterOf = (row: number) => String.fromCharCode(65 + row);

const FORM = "[data-ask-form]";
const CONTROL = "a, button, input, select, textarea, summary, [contenteditable], [role]:not([role=log], [role=region])";

/** Whether the keys at `target` are for the card `form`, and from which place. */
export function placeOf(target: EventTarget | null, form: HTMLElement): Place | undefined {
	if (!(target instanceof Element)) return undefined;
	if (form.contains(target)) return target.matches("textarea") ? "own" : "card";
	if (!form.checkVisibility() || form.closest("[inert]") !== null) return undefined;
	const { top, bottom } = form.getBoundingClientRect();
	if (bottom < 0 || top > innerHeight) return undefined;
	const box = messageBoxOf(form);
	const field = box?.querySelector("[data-message]");
	// `data-empty` is Elanor's name for a box without text and without mentions.
	if (field?.contains(target)) return "empty" in field.dataset && isLast(form, box!.parent) ? "message" : undefined;
	const nowhere = target === document.body || (target.contains(form) && !target.matches(CONTROL));
	return nowhere && isLast(form, document) ? "page" : undefined;
}

/** With several open cards, only the last one takes keys from outside. */
function isLast(form: HTMLElement, around: ParentNode): boolean {
	return [...around.querySelectorAll(FORM)].at(-1) === form;
}

/** The message box of the chat with the card, and the element that has both. */
function messageBoxOf(form: HTMLElement) {
	for (let parent = form.parentElement; parent !== null; parent = parent.parentElement) {
		const box = parent.querySelector<HTMLElement>("[data-composer]");
		if (box !== null) return { parent, querySelector: (names: string) => box.querySelector<HTMLElement>(names) };
	}
	return undefined;
}

/** Gives the focus to the message box of the chat with the card. */
export function focusMessageBox(form: HTMLElement): void {
	messageBoxOf(form)?.querySelector("[data-message]")?.focus({ preventScroll: true });
}
