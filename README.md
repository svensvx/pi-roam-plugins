# pi-roam-plugins

Three plugins for [Pi Roam](https://pi.dev/roam): your agent asks you questions with options, shows its steps as a live
to-do list, and searches the web.

![A card in the chat with the question "How should people reserve a book?", three options and a line for own words. The first option is recommended.](pictures/question.webp)

*The question card in Pi Roam's own look, light theme.*

## Install

You need Pi Roam 1.10 or newer. The computer that runs your Pi needs Git and [Node.js](https://nodejs.org) with npm. On
the **Plugins** page, choose **Add plugin** and enter this address:

```text
https://github.com/svensvx/pi-roam-plugins
```

This installs all three plugins, in about a minute. The questions and the list work at once. The web search needs
[an API key](web/README.md#keys). You can turn off each plugin alone.

If you see `installing its dependencies failed`, install Node.js with npm, restart Pi, and add the plugins again.

The plugins are tested on macOS, with Pi Roam 1.10 and 1.12.

## The plugins

### [Questions with options](ask/README.md)

When the agent needs a decision, it asks with this card and waits. Click an option, use the keyboard, or write your own
answer. One card has up to four questions.

The agent decides when to ask. To make it ask, write "Ask me what you must know first."

### [To-do list](todo/README.md)

For longer work, the agent keeps a list of its steps. The card stays at its place in the chat and changes while the
agent works.

![A card in the chat with six steps. Two are done, one is in progress and three are open.](pictures/to-do-list.webp)

*The list in the middle of the work, in Pi Roam's own look, light theme.*

### [Web search and fetch](web/README.md)

The agent can search the web and read pages. This goes through DeepSeek, Exa or both, with **your own API key**:

| Your key | What the agent gets | Price in December 2026 |
|---|---|---|
| [DeepSeek](https://platform.deepseek.com/api_keys) | `web_search`, `web_fetch` | [$0.75](https://api-docs.deepseek.com/quick_start/pricing) for 1,000 searches or pages |
| [Exa](https://dashboard.exa.ai/api-keys) | `exa_search`, `exa_contents` | [$7](https://exa.ai/docs/reference/pricing) for 1,000 normal searches, $1 for 1,000 pages; $10 free each month |

Without a key, the agent does not get the tools. [Where to put the key](web/README.md#keys).

The search words and the page addresses go to the company whose tool the agent uses. The other two plugins send nothing
to other services.

## Turn off or remove

- **One plugin:** use its switch on the **Plugins** page.
- **Only in one project or session:** open its Settings, then **Agent tools**. In the menu of **Questions**, **To-do
  list** or **Web**, choose **Disable here**.
- **All three:** on the **Plugins** page, open one of them and choose **Remove**. First answer or stop the open
  questions, because their agents wait. Your chats stay, but they no longer show the cards. The cards come back if you
  add the plugins again.

## More for Pi Roam

- [pi-roam-modern-design](https://github.com/svensvx/pi-roam-modern-design): a quieter look. The cards fit to it.
- [pi-roam-claude-sub](https://github.com/svensvx/pi-roam-claude-sub): Claude models on your Claude plan.

## License

[MIT](LICENSE). This is an independent project. Earendil (the maker of Pi Roam), DeepSeek and Exa did not make it and do
not endorse it.

- The parameters and the instructions of `ask_user_question` come from
  [rpiv-ask-user-question](https://github.com/juicesharp/rpiv-mono/tree/main/packages/rpiv-ask-user-question) by
  juicesharp (MIT), a package for the terminal agent pi.
- `todo_write` is similar to the to-do tool of Claude Code. The code and the texts are new.
- The icons in the question card are from [Lucide](https://lucide.dev) ([ISC and MIT](ask/icons.LICENSE.txt)).

To work on the plugins, read [AGENTS.md](AGENTS.md).
