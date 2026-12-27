# To-do list

Gives the agents the tool `todo_write`. For work with three or more steps, an agent keeps a list. You see it as a card in the chat, at the place where the agent made the plan, and it changes there while the agent works.

## The card

- A filled circle with a check is done, a turning ring is in progress, and a dashed circle is open.
- One plan has one card. A later call changes it and adds no line to the chat.
- A finished plan stays in the chat. A new plan gets a new card.
- After a stop, the ring stands still. With reduced motion it never turns.
- A list with more than ten steps scrolls inside the card and follows the step in progress.
- The words of the agent are plain text.

## Good to know

- The main agent and each subagent have lists of their own.
- A list survives a reload, a restart and a compaction. After a compaction, the agent gets the open list again until its next call.
- An open list goes on in a later run if it keeps at least one step. A list with only other steps is a new plan.
- Pi Roam still counts the calls in the small "steps" number of a run.
- You can turn the tool off in the Settings: **To-do list** under **Agent tools**. A project or a session can have its own switch.

## How it works

- `tool.ts` checks a list and writes it into a document of the conversation (`store.ts`).
- The call that starts a plan has a result in the chat: the card (`card.tsx`). The card follows the document live.
- `empty-lines.ts` hides the line of a run that only updated the list. Pi Roam has no official way for this. The file reads the page, so an update of Pi Roam can break it. Then the line "1 step" shows again, and the card still works.

After an update of Pi Roam, run the browser tests: they find a line that shows again.
