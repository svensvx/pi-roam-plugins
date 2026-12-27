// What the card reads out of the agent's texts: the mark "(Recommended)" and a drawing made of characters.

const RECOMMENDED = /\s*\((?:recommended|empfohlen)\)\s*$/i;

/** A label without the "(Recommended)" at its end. The answer to the agent always has the complete label. */
export function shownLabel(label: string): { readonly label: string; readonly recommended: boolean } {
	const short = label.replace(RECOMMENDED, "");
	return short === "" || short === label ? { label, recommended: false } : { label: short, recommended: true };
}

/** One block of code that is the whole preview: its language and its text. */
const ONE_BLOCK = /^\s*(`{3,}|~{3,})([^\n`]*)\n([\s\S]*?)\n?[ \t]*\1\s*$/;
const PLAIN = new Set(["", "text", "txt", "plain", "plaintext", "ascii"]);
const TABLE = /^\s*\|?\s*:?-{3,}:?\s*(?:\||$)/m;
/** Lines and blocks for drawings, a frame such as `+---+`, or columns made with spaces. */
const DRAWN = /[\u2500-\u259f]|^\s*\+[-=+]{2,}|\S {3,}\S/m;

/**
 * The text of a preview that is a drawing, else `undefined`: then it is Markdown. Markdown joins the lines and the
 * spaces of a drawing that has no code fence, so its columns would be lost.
 */
export function drawingOf(preview: string): string | undefined {
	const [, fence, language, code] = ONE_BLOCK.exec(preview) ?? [];
	if (fence !== undefined && !code!.includes(fence))
		return PLAIN.has(language!.trim().toLowerCase()) ? code : undefined;
	if (/^\s*(?:```|~~~)/m.test(preview) || TABLE.test(preview)) return undefined;
	return DRAWN.test(preview) ? preview.replace(/^\s*\n|\s+$/g, "") : undefined;
}
