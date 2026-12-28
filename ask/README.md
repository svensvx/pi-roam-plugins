# Questions with options

Gives the main agent of each session the tool `ask_user_question`. The questions show in a card in the chat, and the agent waits for the answers.

## The card

- One call has 1 to 4 questions, each with 2 to 4 options. The card shows one question at a time.
- **One choice:** a click on a row answers and shows the next question. After the last one, the answers go to the agent.
- **Several choices** (`multiSelect`): tick the rows, then "Next" or "Send".
- **Something else:** write in the last row. Return or the arrow sends it.
- **Skip** goes on without an answer to this question. If no question has an answer, it closes the questions.
- **Previews:** beside the options, or below them in a narrow place. The preview follows the pointer and the arrow keys. With a finger, the first tap shows the preview and the second one answers.
- "(Recommended)" at the end of a label shows as a pill. The agent gets the complete label.
- The answers that you did not send yet stay on this device, also after a reload.
- The card also shows in the Inbox under "Waiting for me", with the same answers.

### A note to an option

The last row is also the note:

- Write the note first, then click the option. Both go to the agent.
- Or go back to a question that has an answer. The row now says "Add a note".
- To drop the option and keep only your words, click the letter of the last row.

### Keys

| Key | What it does |
|---|---|
| ↑ ↓ | go to a row |
| A to E, 1 to 5 | answer with this row, or tick it |
| Return | answer with the active row. With several choices: "Next" or "Send" |
| Space | tick the active row |
| ← → | show the question before or after this one |
| Escape | leave the input line. It never closes the questions |

The card does not take the focus. While the message box is empty, ↑, ↓ and Return there are for the card. All other keys there are the start of a message.

## Good to know

- The agent sleeps while it waits, and the answer also arrives after a restart. After 30 days the questions close.
- You can also type a normal message instead: the card closes, and the agent reads the message at once. This needs the chat to be open in the app or in a browser.
- Stop also closes the questions. Escape in the empty message box is Stop in Pi Roam.
- Subagents do not get the tool: they report to the main agent, and that one asks.
- You can turn the tool off in the Settings: **Questions** under **Agent tools**. A project or a session can have its own switch.
- Before you turn off or remove the plugin, answer or stop the open questions: their agents wait for the answers.

## For an edit

- `card.tsx` has the open question, `form.tsx` the answers and the sending, `keys.ts` the keys, `texts.ts` what is a drawing and what is Markdown.
- `frame.tsx` hides the frame and the title that Pi Roam draws around the form in the chat. A screen reader still reads them.
- The card uses these names of Pi Roam: `data-composer`, `data-message` and `data-empty` (the message box). Without them, only the keys from the message box are lost.
- With the look of [pi-roam-modern-design](https://github.com/svensvx/pi-roam-modern-design) (`svx.look`), the mark "Needs your input" comes from there (`data-look-needs-input`).
- The parameters and the instructions for the agent come from [rpiv-ask-user-question](https://github.com/juicesharp/rpiv-mono/tree/main/packages/rpiv-ask-user-question) (MIT). The code is new.
- The icons are from Lucide: `icons.LICENSE.txt`.
