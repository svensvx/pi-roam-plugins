# pi-roam-plugins

Three plugins for [Pi Roam](https://pi.dev/roam). README.md is for users; this file is for work on the plugins. Each
folder in `chord.plugins` of `package.json` is one plugin, and its README has the behavior.

- `ask/` (`svx.ask`): `ask_user_question`, a card with questions and options in the chat.
- `todo/` (`svx.todo`): `todo_write`, the steps of an agent as one live card in the chat.
- `web/` (`svx.web`): `web_search` and `web_fetch` (DeepSeek), `exa_search` and `exa_contents` (Exa).
- `pictures/`: the pictures of README.md, and the script that takes them. It is no plugin.

## Commands

Use Node 26.15.1 or newer. If the `node` on your PATH is older, use the one of the installed Pi Roam. On macOS:

```sh
export PATH="$(ls -td ~/Library/Application\ Support/Pi/runtime/*/ | head -1)node/bin:$PATH"
bun install --ignore-scripts   # type packages and test kit, 436 MB
bun run format
bun run check                  # types, Biome, and the check of Pi Roam
bun run test                   # fake keys and a fake web: no request to an API
```

The page tests open a real browser and run only when asked. Run them before each release and after an update of Pi Roam:

```sh
PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<headless Chromium> bun run test
CHROMIUM_BIN=<headless Chromium> bun run pictures      # after a change of a card. Then look at both pictures
```

The headless shell of Playwright (`~/Library/Caches/ms-playwright/`) works. `LOOK=<folder of a plugin>` takes the
pictures with another look, and `OUT=<folder>` writes them there.

## Release

People's Pis follow `main`: a push to `main` is a release.

1. Run all commands above.
2. Give `package.json`, each changed `plugin.json` and `CHANGELOG.md` the new version.
3. Commit, tag the commit `v<version>`, and push both.

The prices in `README.md` and `web/README.md` have a month. Check them on the linked pages before a release.

## A new plugin

Make its folder, add its name to `chord.plugins`, and add it to README.md, CHANGELOG.md and the list above. The types,
the tests (`<plugin>/test/*.test.ts`) and the export of its `contract.ts` need no other change.

## Rules

- Never change an id (`svx.ask`, `svx.todo`, `svx.web`), a kind or a request type: stored data names them. Each change of
  their members, of a list of switches or of a stored value needs its next version with a migration. Read `data.md` and
  `harness.md`.
- The code of a plugin imports only from its own folder and from `@earendil-works/pi-roam`. Copy shared code.
- The plugins share one `node_modules`, here. It must not be in a plugin folder, because Pi Roam then finds plugins inside
  a plugin.
- `peerDependencies` promises Pi Roam 1.10. Do not use a newer API without a change there and in README.md.
- The docs are in `node_modules/@earendil-works/pi-roam/docs/`. Start with `writing-plugins.md`.
- No test sends a request to a real API or reads a real key.

## Gotchas

- With this folder as a plugin source, an edit has no effect in the running Pi until an Apply:
  `pi__control__plugins__apply({})`.
- A test server takes the folder of each plugin, not this folder: otherwise each plugin fails with "outside the plugin's
  root".
- `switchedTools` of the harness takes only tools behind code mode. `web/worker.ts` shows how a tool with `direct: true`
  gets a switch.
- `web/worker.ts` looks for the keys once, when the worker of a session starts. `ready` holds the first message until
  then.
- `security` finds the Keychain through `HOME`. With another `HOME`, it finds no item.
- Give each `data-*` name in the page a prefix of the plugin, such as `data-todo-working`. Pi Roam uses the short names
  (`data-working` is its moving dots), and plugins for the look style them.
- `todo/empty-lines.ts` and `ask/frame.tsx` read how Pi Roam draws a run and a request. An update of Pi Roam can break
  them: the browser tests show it.
- Do not change a global of the process, such as the `fetch` dispatcher: all plugins of a session share one worker.
- `web/test/worker.test.ts` is the example for a test with a real server and worker, and `ask/test/` for one with a person
  who answers.
