// What a web tool answers. The model reads the text, cut to the limits. A script gets the whole value.

import type { Context, JsonValue } from "@earendil-works/pi-roam/v1";
import type { ToolExecutionApi } from "@earendil-works/pi-roam/v1/worker";

/** What the model reads of one result. The harness cuts the rest off. */
export const OUTPUT_LIMITS = { maxBytes: 50 * 1024, maxLines: 2000 } as const;

/**
 * The answer with `text` for the model and `value` for scripts. A text over the limits also goes to a temporary file
 * (its name ends with `suffix`) on the machine where the session works, and the model gets the path.
 */
export async function answer(
	text: string,
	value: JsonValue,
	suffix: ".json" | ".md",
	api: Pick<ToolExecutionApi, "env" | "diagnostic">,
	context: Context,
) {
	if (isTooLong(text) && api.env !== undefined) {
		// The result is paid for: a file that cannot be written is no reason to lose it.
		const file = await api.env.createTempFile({ prefix: "pi-web-", suffix }, context);
		const written = file.ok ? await api.env.writeFile(file.value, text, context) : file;
		api.diagnostic(
			file.ok && written.ok
				? {
						severity: "info",
						code: "full_output",
						message: `Full output: ${file.value} (read it with offset/limit)`,
					}
				: { severity: "warn", code: "full_output", message: "The full output could not be saved to a file." },
		);
	}
	return { output: [{ type: "text" as const, text }], structuredOutput: value };
}

function isTooLong(text: string): boolean {
	return Buffer.byteLength(text) > OUTPUT_LIMITS.maxBytes || text.split("\n").length > OUTPUT_LIMITS.maxLines;
}
