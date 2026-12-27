// Takes away what Pi Roam draws around the form in the chat: a frame, a title, a status and a heading. Pi Roam has no
// option for that, so the frame gets a name (`data-ask-frame`), and `frame.css` has the rules for it.
//
// Pi Roam removes the form while it reads the request again: after an answer, and after each change in the Inbox. The
// rule `:has([data-ask-form])` would show the title for that moment, and the card would blink. So a copy of the card
// stands there until the form is back.

import { type ReactNode, useLayoutEffect, useRef } from "react";
import "./frame.css";

/** If the form is away for longer than this, Pi Roam's own card comes back. */
const AWAY_MS = 1000;
const COPY = "data-ask-copy";

export function Framed({ inChat, children }: { readonly inChat: boolean; readonly children: ReactNode }) {
	const root = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const form = root.current;
		const frame = form?.parentElement;
		if (!inChat || !form || !frame) return;
		frame.dataset.askFrame = "";
		frame.querySelector(`:scope > [${COPY}]`)?.remove();
		return () => {
			const copy = copyOf(form);
			frame.append(copy);
			setTimeout(() => {
				// The form came back and took the copy away.
				if (copy.parentElement !== frame) return;
				copy.remove();
				delete frame.dataset.askFrame;
			}, AWAY_MS);
		};
	}, [inChat]);
	return (
		<div data-ask-root="" ref={root}>
			{children}
		</div>
	);
}

/** `form` as a picture: without the names that the keys and a screen reader look for. */
function copyOf(form: HTMLElement): HTMLElement {
	const copy = form.cloneNode(true) as HTMLElement;
	for (const element of [copy, ...copy.querySelectorAll("*")])
		for (const name of element.getAttributeNames())
			if (name === "id" || name.startsWith("data-ask-")) element.removeAttribute(name);
	const fields = form.querySelectorAll("textarea");
	for (const [index, field] of copy.querySelectorAll("textarea").entries()) field.value = fields[index]!.value;
	copy.setAttribute(COPY, "");
	copy.ariaHidden = "true";
	copy.inert = true;
	return copy;
}
