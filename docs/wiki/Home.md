# Chess From Scratch

Chess From Scratch lets you build your own chess engine by putting blocks together, a bit like Scratch. Every block is real Rust code. When you are happy with your engine, you download it as a normal Rust project, build it, and play against it. The [desktop app](The-Desktop-App) builds and runs it for you.

You don't need to know Rust to start. You will pick it up on the way, one block at a time.

## Where to start

- **Never made an engine before?** Follow [Your first engine](Your-First-Engine). It takes about ten minutes. (The same steps are in the app: **☰ > Tutorial: your first engine**.)
- **Your engine works? Make it stronger.** The second tutorial, **☰ > Tutorial: branches and tests**, turns the random mover into a Negamax search in a [branch](Branches), [tests](Testing-Changes) it and keeps it.
- **Ready to write code yourself?** Two tutorials have you type a whole block, every line: **☰ > Tutorial: your own evaluation term** (a bonus for the centre) and **☰ > Tutorial: your own search block** (null move pruning, seen in the search tree). See [Making a new block](Making-A-New-Block).
- **Want to know what all the blocks are?** Read [The canvas](The-Canvas).
- **Want to look at the code?** Read [Reading the code](Reading-The-Code).

## Making blocks your own

- [Changing a block](Changing-A-Block): make your own version of any block, even the Engine block itself.
- [Making a new block](Making-A-New-Block): write a block from scratch.
- [Blocks on top of blocks](Blocks-On-Top-Of-Blocks): build one idea on top of another, step by step.
- [Coding in VS Code](Coding-In-VS-Code): write code in a real editor and let the app turn it into blocks.
- [Adding files](Adding-Files): put code in any file, or add files of your own.

## Using your engine

- [The desktop app](The-Desktop-App): build, run and talk to your engine with one click, with a terminal. Works offline.
- [Branches](Branches): try an idea in a copy of your engine, then keep it or delete it.
- [Playing your engine](Playing-Your-Engine): play a branch on the board, or let two branches play (desktop app).
- [Testing your changes](Testing-Changes): find out if a change made your engine stronger (desktop app).
- [Reviewing games](Reviewing-Games): let your engine go through a game and mark its mistakes.
- [The search tree](The-Search-Tree): see every position your engine looked at to choose a move, and what each block did.
- [Build, test and play](Build-Test-Play): compile it, check it, play it, and test if a change made it stronger.
- [Saving and sharing](Saving-And-Sharing): where your work is kept, and how to move blocks between projects.

## Look things up

- [Block file reference](Block-File-Reference): every line a block file can have.
- [Problems and fixes](Troubleshooting): when something does not work.

## Help make it better

- [Feedback and contributing](Feedback-And-Contributing): report a bug, share an idea or a block, or help with the code.
