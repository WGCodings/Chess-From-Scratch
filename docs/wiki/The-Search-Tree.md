# The search tree

Click **Tree** at the top, next to **Engine**, **Tests** and **Play**. The Tree view shows how your engine searches: every position it looked at to choose one move, which moves it tried, how deep, and why it stopped.

It is the best way to see what a block really does. Record a tree, add a block in a [branch](Branches), record again, and compare.

## Record a tree

This needs the [desktop app](The-Desktop-App).

1. Pick a **Branch**.
2. Leave **Position** empty for the start position, or paste a FEN.
3. Pick a **Depth**. Start small: **3 to 5**. Every extra ply makes the tree a few times bigger.
4. **Keep at most** limits how many nodes are kept (the search itself always finishes).
5. Click **● Record tree**.

The app builds a copy of your engine with a recorder in its search (in its own folder, ending in `-tree`). Your engine itself never gets this code: the code view and exported projects stay the same.

On the website, **Sample tree** opens a tree recorded from an engine with every block. **Save tree** and **Open tree file…** work everywhere, so you can look at a tree from the app on the website too.

## Reading the tree

Each row is a position (a **node**), in the order the search visited them. Click **▸** to open a node and see the moves searched from there.

| On a row | What it means |
|---|---|
| `e4` | the move that leads to this position |
| `+0.25` | its score, for the side that played the move (in pawns) |
| `d3` | depth left: how many more plies the search goes. `q`: quiescence search, captures only |
| `reduced 2` | searched 2 plies less deep than normal (late move reductions) |
| `extended 1` | searched deeper than normal (an extension) |
| `null move` | a null move: the side to move passes (null move pruning) |
| `zero window` | searched only to answer "is this better or not?" (principal variation search) |
| `re-search` | the same move again, now fully, because the first try looked good |
| `1,234 below` | nodes in the search below this one |

The coloured tag says **what ended the node**:

- **cutoff** (blue): a beta cutoff. The move was so good that the opponent will avoid this position, so the other moves are not needed. This is alpha-beta at work.
- **all moves** (green): every move was searched.
- **stand pat**, **eval**, **mate** (grey): a leaf: the position was scored without searching further.
- **a block's name** (yellow): a block ended the node, for example *Null move pruning*, *Reverse futility pruning* or *Transposition table*, or one of your own blocks. When a block stopped the move loop, the tag says after which move (*My pruning after move 8 of 30*), and when you open the node a last grey row counts the moves it didn't search.

A tag is about the row's own position: *cutoff at move 1* on `c6` means the first reply searched from `c6` was already good enough, so `c6` shows a single move below it. That is alpha-beta working, not something pruned by mistake.

A move that was **skipped** without being searched is crossed out.

Click a row to see its position on the board, the window (alpha and beta), the score, how many of the legal moves were searched, and what ended it. **Record from here** makes that position the root of a new tree.

**Open the best line** opens the nodes along the moves the engine expects. Use **↑ ↓** to move through the rows, **→** to open and **←** to close.

## The summary

On the left:

- **Best move**, **Nodes**, and how many were normal search and quiescence nodes.
- **What ended the nodes**: how often each reason ended a node.
- **Moves not searched, by**: the blocks that skipped moves.
- **Nodes per ply**: how many nodes at each distance from the root.

**Compare** appears after two trees: pick the other tree to see the numbers side by side. Record `main` and a branch on the same position and depth to see how many nodes a block saves.

## Your own blocks in the tree

Your blocks show up by their name. When a block's code `return`s, `break`s out of the move loop or `continue`s to skip a move, the recorder knows which block's lines did it. The [search block tutorial](Making-A-New-Block) (☰ > *Tutorial: your own search block*) uses this to show null move pruning at work: its passes are the `null move` rows, and the positions it cuts carry its name.
