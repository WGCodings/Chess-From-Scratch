import { describe, expect, it } from "vitest";
import { TreePositions, depthChange, isResearch, parseTree, reasonText, scoreText, summarize, treeToJson } from "./tree";
import { moveLabel } from "./play";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const json = JSON.stringify({
  v: 1,
  fen: START,
  depth: 3,
  best: "e2e4",
  searchNodes: 6,
  total: 6,
  truncated: false,
  nodes: [
    [-1, "", 0, 0, 3, -32000, 32000, 20, "all", 20, -1],
    [0, "e2e4", 0, 1, 2, -32000, 32000, -20, "all", 20, -1],
    [1, "e7e5", 0, 2, 1, -32000, 32000, 20, "cutoff", 29, 2],
    [2, "0000", 1, 3, 0, -1, 0, -5, "stand_pat", 29, -1],
    [0, "d2d4", 0, 1, 0, -21, -20, 30, "null_move_pruning", 20, -1],
    [0, "d2d4", 0, 1, 2, -32000, 20, 30, "all", 20, -1],
    [0, "a2a3", 2, 1, 0, 0, 0, 0, "my_lmp", 0, -1],
  ],
});

describe("search trees", () => {
  const t = parseTree(json, "test");

  it("links children and counts subtrees", () => {
    expect(t.roots).toEqual([0]);
    expect(t.nodes[0]!.children).toEqual([1, 4, 5, 6]);
    expect(t.nodes[0]!.size).toBe(7);
    expect(t.nodes[1]!.size).toBe(3);
    expect(parseTree(treeToJson(t)).nodes.length).toBe(7);
  });

  it("knows positions and moves, null moves included", () => {
    const pos = new TreePositions(t);
    expect(pos.line(2)).toEqual(["e4", "e5"]);
    expect(pos.san(3)).toBe("null move");
    expect(pos.fen(3).split(" ")[1]).toBe("b");
    expect(pos.san(6)).toBe("a3");
  });

  it("sees reductions and re-searches", () => {
    expect(depthChange(t, t.nodes[4]!)).toBe(-2);
    expect(isResearch(t, t.nodes[5]!)).toBe(true);
    expect(isResearch(t, t.nodes[1]!)).toBe(false);
  });

  it("sums up what ended the nodes and what skipped moves", () => {
    const s = summarize(t);
    expect(s.nodes).toBe(7);
    expect(s.skipped).toBe(1);
    expect(s.endings[0]).toEqual({ reason: "all", nodes: 3 });
    expect(s.stops).toEqual([{ reason: "my_lmp", nodes: 1 }]);
  });

  it("names reasons and scores for people", () => {
    expect(reasonText("cutoff", t.nodes[2]!, () => null)).toBe("Beta cutoff after move 3: the rest is not needed");
    expect(reasonText("null_move_pruning", t.nodes[4]!, () => "Null move pruning")).toBe("Null move pruning");
    expect(scoreText(25)).toBe("+0.25");
    expect(scoreText(31_000 - 3)).toBe("mate in 2");
    expect(scoreText(-32_000)).toBe("−∞");
  });
});

describe("move labels in a review", () => {
  it("marks moves by the winning chances they lose", () => {
    expect(moveLabel({ cp: 20 }, { cp: -10 }).label).toBe(null);
    expect(moveLabel({ cp: 50 }, { cp: 250 }).label).toBe("mistake");
    expect(moveLabel({ cp: 0 }, { mate: 3 }).label).toBe("blunder");
    // Already lost: another bad move changes little.
    expect(moveLabel({ cp: -900 }, { cp: 1200 }).label).toBe(null);
  });
});
