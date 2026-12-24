# Reviewing games

After a game in **Play**, your engine can go through it and show where a move lost ground. This needs the [desktop app](The-Desktop-App) to run the engine; looking through a game works on the website too.

## Open a game

- **A game you just played**: when it ends, the **Review** card appears under the game.
- **Any game**: in Play, open **Review a game from a PGN**, paste the PGN and click **Open the game**.
- **A game from a test**: open a test in **Tests**, then **Games: review one**, and click **Review** next to a game. Tests save their games (fastchess writes a PGN file in the app's tests folder).

Click a move in the list to see that position. **⏮ ◀ ▶ ⏭** move through the game.

## Review it

Pick the **Engine (branch)** that reviews, and a **Depth**, then click **▶ Review the game**. It searches every position, one after the other.

- **The graph** shows the evaluation over the game, from White's view: the light area is White's share, the dark area Black's. Click it to jump to a move.
- **Marks** on moves: `?!` an inaccuracy, `?` a mistake, `??` a blunder. The marks come from how much the move lowered the side's winning chances (10, 20 and 30 percentage points, as on Lichess).
- **Click a marked move**: you see what it changed, and the move your engine would have played there with its line. A green arrow shows that move on the board.
- **Search tree here** opens the position in the [Tree](The-Search-Tree) view, to see why your engine thinks what it thinks.

## Good to know

- The review is only as good as the engine that reviews. A weak engine at a low depth misses things; try a stronger branch or a higher depth.
- A review of your own engine's game shows where *it* went wrong by its own standards. To find a mistake it can't see, paste the PGN into [Lichess](https://lichess.org/paste) and compare.
