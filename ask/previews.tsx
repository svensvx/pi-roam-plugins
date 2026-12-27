// The previews of the options, one over the other: all take their place, so the card keeps its height.

import { Markdown } from "@earendil-works/elanor-markdown/react";
import type { Question } from "./contract.ts";
import styles from "./previews.module.css";
import { drawingOf } from "./texts.ts";

type Props = {
	readonly options: Question["options"];
	/** The option whose preview shows. */
	readonly shown: number;
};

export function Previews({ options, shown }: Props) {
	return (
		<div className={styles.area} data-ask-previews="">
			{options.map(({ label, preview }, row) =>
				preview === undefined || preview.trim() === "" ? null : (
					<div
						className={styles.frame}
						data-ask-preview={label}
						data-shown={row === shown ? "" : undefined}
						key={label}
					>
						<Preview text={preview} />
					</div>
				),
			)}
		</div>
	);
}

function Preview({ text }: { readonly text: string }) {
	const drawing = drawingOf(text);
	return drawing === undefined ? <Markdown text={text} /> : <pre className={styles.drawing}>{drawing}</pre>;
}
