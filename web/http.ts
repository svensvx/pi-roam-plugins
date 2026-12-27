// What both API clients do with a request and its response.

import { setTimeout as sleep } from "node:timers/promises";
import type { JsonObject } from "@earendil-works/pi-roam/v1";

/** The wait before the second try. A lost network needs a moment to come back. */
const RECONNECT_WAIT_MS = 500;

/**
 * `fetch`, with a second try when no connection was made. The API got nothing then, so the call cannot cost twice.
 *
 * Node gives each address 500 ms to connect, and one lost packet takes longer than that. A plugin must not raise the
 * limit, because it is the same for the whole process.
 */
export async function fetchApi(url: string, init: RequestInit): Promise<Response> {
	for (let attempt = 1; ; attempt++) {
		try {
			return await fetch(url, init);
		} catch (error) {
			const cause = (error as { readonly cause?: NetworkError }).cause;
			// A cancelled call and a passed deadline have no cause.
			if (cause === undefined) throw error;
			if (attempt === 2 || !isUnconnected(cause))
				throw new Error(`No answer from ${new URL(url).host}: ${cause.message || cause.code}`, { cause: error });
		}
		await sleep(RECONNECT_WAIT_MS, undefined, init.signal ? { signal: init.signal } : {});
	}
}

/** Why Node's `fetch` got no answer. `errors` has one entry for each address, when there are several. */
type NetworkError = {
	readonly message: string;
	readonly code?: string;
	readonly syscall?: string;
	readonly errors?: readonly NetworkError[];
};

/** Whether the failure came before the connection: no answer, a refusal, no route or an unknown host. */
function isUnconnected({ code, syscall, errors }: NetworkError): boolean {
	const call = errors?.[0]?.syscall ?? syscall;
	return code === "UND_ERR_CONNECT_TIMEOUT" || call === "connect" || call === "getaddrinfo";
}

/** The JSON object in the response's body, else `undefined`. */
export async function readObject(response: Response): Promise<JsonObject | undefined> {
	const text = await response.text();
	try {
		const data: unknown = JSON.parse(text);
		return typeof data === "object" && data !== null && !Array.isArray(data) ? (data as JsonObject) : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Why the request failed, in the words of the API: `error` (Exa) or `error.message` (DeepSeek), without the key. It is
 * never the body itself, because an HTML error page does not belong in the model's context.
 */
export function failureReason(response: Response, data: JsonObject | undefined, key: string): string {
	const error = data?.error as string | { readonly message?: unknown } | null | undefined;
	const message = typeof error === "string" ? error : error?.message;
	return (typeof message === "string" ? message : response.statusText).replaceAll(key, "[redacted]").slice(0, 500);
}
