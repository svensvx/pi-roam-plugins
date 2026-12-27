# Web search and fetch

Gives each agent four tools for the web. They use the APIs of DeepSeek and Exa, with your own keys.

| Tool | API | Use |
|---|---|---|
| `web_search` | DeepSeek | the first search: 1 to 50 results (default 5), with the page text on request |
| `web_fetch` | DeepSeek | one known URL, as Markdown |
| `exa_search` | Exa | weak results of DeepSeek, a category, a domain list or a structured answer |
| `exa_contents` | Exa | several URLs in one call, fresh content, or a page that `web_fetch` cannot read |

The agent selects the tool, and the tool descriptions tell it how. The plugin never changes from one API to the other by
itself.

## Keys

You need a key of DeepSeek, of Exa, or of both. One is enough. An agent gets only the tools that have a key.

| | DeepSeek | Exa |
|---|---|---|
| Get a key | [platform.deepseek.com](https://platform.deepseek.com/api_keys) | [dashboard.exa.ai](https://dashboard.exa.ai/api-keys) |
| Price in December 2026 | [$0.75 for 1,000 searches or pages](https://api-docs.deepseek.com/quick_start/pricing), from a balance that you fill first | [$7 for 1,000 normal searches, $12 to $15 for deep ones, $1 for 1,000 pages](https://exa.ai/docs/reference/pricing). $10 are free each month |
| Keychain item | `pi-deepseek-api-key` | `pi-exa-api-key` |
| Variable | `DEEPSEEK_API_KEY` | `EXA_API_KEY` |

Put the key on the computer that runs your Pi. Do not paste it into a chat.

**On a Mac, use the Keychain.** Run the line for your key in a terminal. It asks for the key:

```sh
security add-generic-password -a "$USER" -s pi-deepseek-api-key -w
security add-generic-password -a "$USER" -s pi-exa-api-key -w
```

Then start a new session. For your other sessions, restart Pi: press ⌘K and choose **Restart server**.

**On Linux, use the variable.** Set it in the profile of your login shell, for example
`export EXA_API_KEY=...` in `~/.profile`. Then log in again and run `pi-roam restart`.

If you use the terminal agent pi with `/login deepseek`, the plugin finds that key in `~/.pi/agent/auth.json`. It must be
the key itself, not a `!command` or a `$VARIABLE`.

The order is: the variable, the Keychain, the login of pi. The plugin reads the key at each call and stores no copy.

## What goes out

- A search sends the search words and the filters to DeepSeek (China) or Exa (USA). `web_search` can also send your
  question, in up to 128 characters.
- To read a page, the tool sends the address of the page. The company loads the page, not your computer.
- Nothing else of the chat goes out, and nothing goes to the maker of this plugin.
- The agent writes the search words. So do not let it search for things that must stay private.
- See the privacy policies of [DeepSeek](https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html) and
  [Exa](https://exa.ai/privacy-policy).

Everybody who can write to an agent of your Pi uses your keys. To prevent that in a place, choose **Disable here** for
**Web** in its Settings, under **Agent tools**.

## Settings

**Web** under **Agent tools** in the Settings has one switch for each tool. All are on. A project or a session can have
its own switches. A switch that is on does not replace a key.

## Results

- The model reads a maximum of 50 KB or 2,000 lines. The full text of a longer result goes to a temporary file `pi-web-*`
  on the machine of the session, and the model gets the path.
- A script (code mode) gets the full value, not a text: do not use `JSON.parse` on it.

| Tool | Value in a script |
|---|---|
| `web_search` | `{ results }` |
| `web_fetch` | a string |
| `exa_search` | `{ results, output? }` |
| `exa_contents` | `{ results, statuses? }`; a page that failed is only in `statuses` |

## Failures

- No connection: a second try after 0.5 s. The API got nothing, so the call cannot cost twice.
- DeepSeek: a second try after HTTP 408, 429 or 5xx, but not when the API asks for a wait of more than 5 s. A call stops
  after 60 s.
- Exa: no second try after an HTTP error. There is no time limit of its own, because a deep search can take minutes.
- An error gives the status and the reason of the API, without the key. A 404 from `web_fetch` can also mean that the site
  blocks the API.

APIs: [DeepSeek search](https://api-docs.deepseek.com/guides/search/) and
[fetch](https://api-docs.deepseek.com/guides/fetch/), [Exa](https://exa.ai/docs/reference/search).
