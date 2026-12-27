// The questions that an agent asks, the answer of a person, and the switch of the tool.

import { arr, bool, described, obj, opt, participant, type Static, str } from "@earendil-works/pi-roam/v1";
import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { askPlugin } from "./plugin.ts";

export { messages } from "./messages.ts";

/** The tools that Settings can switch off. A change needs the kind's next version: see `docs/harness.md` of pi-roam. */
export const ASK_SWITCHES = ["ask_user_question"] as const;

export const AskToolsKind = askPlugin.thing("tools", toolSwitches(ASK_SWITCHES, "Questions"));

export const Question = obj({
	question: described(str({ min: 1, max: 2000 }), "The complete question. It ends with a question mark."),
	header: described(str({ min: 1, max: 40 }), 'One or two words that name the question, such as "Library".'),
	options: described(
		arr(
			obj({
				label: described(str({ min: 1, max: 200 }), "The option in 1 to 5 words."),
				description: described(str({ max: 2000 }), "What the option means, or its trade-offs."),
				preview: opt(
					described(
						str({ max: 20_000 }),
						"Markdown under the option, for what the user must see to compare: a mockup, code, a diagram.",
					),
				),
			}),
			{ min: 2, max: 4 },
		),
		"2 to 4 different options.",
	),
	multiSelect: opt(described(bool(), "The user can select more than one option. Default: false.")),
});
export type Question = Static<typeof Question>;

/** The answer to one question: the labels of the selected options, and the person's own words. */
export const Answer = obj({ selected: arr(str(), { max: 4 }), text: str({ max: 10_000 }) });
export type Answer = Static<typeof Answer>;

export const NO_ANSWER: Answer = { selected: [], text: "" };

export function isAnswered({ selected, text }: Answer): boolean {
	return selected.length > 0 || text.trim() !== "";
}

const DAY = 24 * 60 * 60 * 1000;

/** The questions of one tool call. The first answer of a person in the session settles them. */
export const Questions = askPlugin.request("questions", {
	version: 1,
	input: obj({ questions: arr(Question, { min: 1, max: 4 }) }),
	answer: obj({ answers: arr(Answer, { min: 1, max: 4 }) }),
	answeredBy: { atLeast: participant },
	raisedBy: "agents",
	workerRaise: true,
	// The answer wakes the call that asked and is its result, so it starts no turn of its own.
	notice: false,
	lasts: 30 * DAY,
	title: messages.message("requestTitle"),
	describe: ({ questions: [first, ...more] }) =>
		more.length === 0 ? first!.question : [first!, ...more].map(({ header }) => header).join(" · "),
	waiting: "Waiting for your answer",
	validateAnswer: ({ questions }, { answers }) => {
		if (answers.length !== questions.length) throw new Error("One answer for each question, in the same order.");
		if (!answers.some(isAnswered)) throw new Error("Answer at least one question, or skip them.");
		for (const [index, { selected }] of answers.entries()) {
			const { options, multiSelect } = questions[index]!;
			if (selected.some((label) => !options.some((option) => option.label === label)))
				throw new Error("Select only options of the question.");
			if (selected.length > 1 && !multiSelect) throw new Error("Select one option only.");
		}
	},
});
