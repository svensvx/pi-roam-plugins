// `ask_user_question`: the questions go to a card in the chat, and the call sleeps until a person answers. The session
// keeps no process for that time, and the answer also arrives after a restart.
//
// The parameters are those of `ask_user_question` in rpiv-ask-user-question, a package for pi. `../LICENSE` has its license.

import { arr, type Context, described, obj, type RequestId, SessionRequestWrites } from "@earendil-works/pi-roam/v1";
import { chord, RequestSettled, type RequestSettledValue, raiseAsAgents } from "@earendil-works/pi-roam/v1/worker";
import { defineTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Answer, type ASK_SWITCHES, isAnswered, Question, Questions } from "./contract.ts";

export const askUserQuestion = defineTool({
	name: "ask_user_question" satisfies (typeof ASK_SWITCHES)[number],
	direct: true,
	// A subagent reports to the main agent, and that one asks.
	scope: "main",
	callers: ["model"],
	replay: "safe",
	description: `Asks the user questions with options, in a card in the chat, and waits for the answers. Use it when you need a decision, a preference or a requirement that you cannot find out yourself. Do not ask such questions in plain text.
- Put all open questions into one call: 1 to 4. Do not make several calls in a row.
- Each question has 2 to 4 options. Each option has a short label, and a description of what it means or its trade-offs.
- The user can always write an own answer or add a note, and can skip the questions. So give no option such as "Other".
- multiSelect: true lets the user select several options. Use it when they do not exclude each other.
- If you recommend an option, put it first and add "(Recommended)" to its label.
- \`preview\` is for what the user must see to compare the options. Labels and descriptions are enough for a simple question.`,
	parameters: obj({
		questions: described(arr(Question, { min: 1, max: 4 }), "The questions, 1 to 4."),
	}),
	execute: async ({ questions }, api, context) => {
		for (const { question, options } of questions)
			if (new Set(options.map(({ label }) => label)).size < options.length)
				throw new Error(`Two options have the same label: "${question}"`);
		// The same call raises the same request again: this also runs after the answer and after a restart.
		const { request, status } = await raiseAsAgents(Questions, { input: { questions }, why: "" }, context);
		const settled = await api.readSignal(RequestSettled, request, context);
		if (settled?.kind === "value") return outcome(questions, settled.value);
		// Closed while no signal could come, such as in an archived session.
		if (status !== "open" && status !== "resolved") return outcome(questions, { status });
		return { kind: "sleep", checkpoint: { request }, signals: [RequestSettled.key(request)] };
	},
	/** The person stopped the run: nobody waits for the answer. */
	cancel: async (_args, { checkpoint }, context) => {
		if (checkpoint !== undefined) await withdraw((checkpoint as { request: RequestId }).request, context);
	},
});

function outcome(questions: readonly Question[], { status, result }: RequestSettledValue) {
	const text =
		status === "resolved"
			? answerText(questions, (result as { answers: Answer[] }).answers)
			: status === "declined"
				? "The user closed the questions without an answer. If a message from them follows, it can contain the answer."
				: "Nobody answered: the questions are closed.";
	return { output: [{ type: "text" as const, text }] };
}

/** The answers as the agent reads them. */
export function answerText(questions: readonly Question[], answers: readonly Answer[]): string {
	const lines = questions.map(({ question }, index) => {
		const answer = answers[index]!;
		if (!isAnswered(answer)) return `"${question}"\n- No answer`;
		return [
			`"${question}"`,
			...answer.selected.map((label) => `- Selected: ${label}`),
			...(answer.text.trim() === "" ? [] : [`- In the user's words: ${answer.text.trim()}`]),
		].join("\n");
	});
	return `The user answered.\n\n${lines.join("\n\n")}`;
}

async function withdraw(request: RequestId, context: Context): Promise<void> {
	await chord(async (ctx) => {
		if (ctx.principal?.kind !== "worker") return;
		await (await ctx.get(SessionRequestWrites, { session: ctx.principal.session })).withdraw({ request }, ctx);
	}, context);
}
