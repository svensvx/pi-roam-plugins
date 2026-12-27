// The answers that a person gave but did not send yet, and the question that they see. They stay on this device over a
// reload and a restart. The chat and the Inbox show the same draft.

import { arr, int, nullable, obj, type RequestId, type Static } from "@earendil-works/pi-roam/v1";
import { plugin, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { Answer, NO_ANSWER } from "./contract.ts";
import { askPlugin } from "./plugin.ts";

const Draft = obj({ answers: arr(Answer, { min: 1, max: 4 }), at: int({ min: 0, max: 3 }) });
export type Draft = Static<typeof Draft>;

export const Drafts = plugin(askPlugin.name).pageSlot<Draft | null>("draft", {
	initial: null,
	stored: { version: 1, schema: nullable(Draft), evict: "last" },
});

/** The draft for `request` with `count` questions, and what changes it. */
export function useDraft(request: RequestId, count: number): readonly [Draft, (next: Draft) => void] {
	const [kept, set] = usePageSlot(Drafts, request);
	const fits = kept !== null && kept.answers.length === count && kept.at < count;
	return [fits ? kept : { answers: Array.from({ length: count }, () => NO_ANSWER), at: 0 }, set];
}
