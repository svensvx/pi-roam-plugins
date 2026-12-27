// The API keys, on the machine of Pi. A call reads its key and keeps no copy.

import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Where the key of each API can be: a variable, then an item of the macOS Keychain, then the login of pi. */
export const KEYS = {
	deepseek: {
		company: "DeepSeek",
		variable: "DEEPSEEK_API_KEY",
		keychain: "pi-deepseek-api-key",
		page: "https://platform.deepseek.com/api_keys",
	},
	exa: {
		company: "Exa",
		variable: "EXA_API_KEY",
		keychain: "pi-exa-api-key",
		page: "https://dashboard.exa.ai/api-keys",
	},
} as const;
export type Api = keyof typeof KEYS;

/** The key of `api`. Without one, an error that says where to put it. */
export async function apiKey(api: Api): Promise<string> {
	const key = await find(api);
	if (key) return key;
	const { company, variable, keychain, page } = KEYS[api];
	throw new Error(
		`No ${company} API key found. Set the variable ${variable}, or store the key in the macOS Keychain as ${keychain}. ` +
			`Get a key at ${page}`,
	);
}

/** Whether `api` has a key. A key that cannot be read counts: the error of the call then says what is wrong. */
export async function hasKey(api: Api): Promise<boolean> {
	return find(api).then(Boolean, () => true);
}

async function find(api: Api): Promise<string | undefined> {
	const { variable, keychain } = KEYS[api];
	return process.env[variable]?.trim() || (await keychainItem(keychain)) || (await piLogin(api));
}

/** The API key of `provider` in the login file of pi, the terminal agent. Without the file or a key: `undefined`. */
async function piLogin(provider: string): Promise<string | undefined> {
	const path = join(homedir(), ".pi/agent/auth.json");
	let text: string;
	try {
		text = await readFile(path, "utf8");
	} catch {
		return undefined;
	}
	let logins: Record<string, { type?: string; key?: string } | undefined>;
	try {
		logins = JSON.parse(text);
	} catch {
		// The error of `JSON.parse` has a piece of the text, and that can be a key.
		throw new Error(`${path} is not valid JSON.`);
	}
	const login = logins[provider];
	if (login?.type !== "api_key" || login.key === undefined) return undefined;
	// pi also takes a shell command (`!…`) or a variable (`$…`) here. Never send such a text as a key.
	if (/^[!$]/.test(login.key))
		throw new Error(`The ${provider} key in ${path} is a reference, and this plugin reads only a literal key.`);
	return login.key.trim();
}

/** The password of the Keychain item `service`. Without the item, or on another system: `undefined`. */
async function keychainItem(service: string): Promise<string | undefined> {
	const item = ["-s", service, "-a", userInfo().username];
	try {
		return (await run("security", ["find-generic-password", ...item, "-w"])).stdout.trim();
	} catch {
		return undefined;
	}
}
