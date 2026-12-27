// Five icons of Lucide (https://lucide.dev), because those of Pi Roam are too heavy here. `icons.LICENSE.txt` has the
// licenses. An icon takes the color and the size of its text.

import type { ReactNode } from "react";

function icon(paths: ReactNode, width: number) {
	return () => (
		<svg
			aria-hidden="true"
			fill="none"
			height="1em"
			stroke="currentColor"
			strokeLinecap="round"
			strokeLinejoin="round"
			strokeWidth={width}
			viewBox="0 0 24 24"
			width="1em"
		>
			{paths}
		</svg>
	);
}

export const ReturnIcon = icon(<path d="M20 4v7a4 4 0 0 1-4 4H4m5-5-5 5 5 5" />, 2);
export const UpIcon = icon(<path d="m5 12 7-7 7 7M12 19V5" />, 1.75);
export const PreviousIcon = icon(<path d="m15 18-6-6 6-6" />, 2);
export const NextIcon = icon(<path d="m9 18 6-6-6-6" />, 2);
export const CheckIcon = icon(<path d="M20 6 9 17l-5-5" />, 3);
