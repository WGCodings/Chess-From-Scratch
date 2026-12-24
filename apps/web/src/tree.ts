// A recorded search tree (from an engine's `tree` command in the trace
// build): its nodes, what ended each one, and the positions along the way.

import { Chess, playUci } from "./chessutil";

export interface TreeNode {
  index: number;
  parent: number;
  /** The move from the parent (UCI); "0000" for a null move; "" for a root. */
  move: string;
  /** Negamax, quiescence, or a move that was skipped. */
  kind: "search" | "quiescence" | "skipped";
  ply: number;
  depth: number;
  alpha: number;
  beta: number;
  score: number;
  /** What ended the node: a block id, or cutoff, all, stand_pat, eval, mate, no_moves, stopped. */
  reason: string;
  /** Legal moves in the position. */
  legal: number;
  /** After this move number (0-based) the remaining moves were not searched; -1 = not stopped. */
  stop: number;
  children: number[];
  /** Nodes in this subtree, itself included. */
  size: number;
}

export interface SearchTree {
  fen: string;
  depth: number;
  best: string;
  /** Nodes the engine counted itself. */
  searchNodes: number;
  /** Nodes the recorder saw (more than were kept when `truncated`). */
  total: number;
  truncated: boolean;
  nodes: TreeNode[];
  roots: number[];
  /** Where the tree came from, for titles. */
  label?: string;
}

const KINDS: TreeNode["kind"][] = ["search", "quiescence", "skipped"];

/** Reads the JSON after `tree ` (or a saved tree file). */
export function parseTree(json: string, label?: string): SearchTree {
  const raw = JSON.parse(json) as {
    fen: string;
    depth: number;
    best: string;
    searchNodes?: number;
    total: number;
    truncated: boolean;
    nodes: [number, string, number, number, number, number, number, number, string, number, number][];
    label?: string;
  };
  if (!raw || !Array.isArray(raw.nodes) || typeof raw.fen !== "string") throw new Error("This is not a search tree file.");
  const nodes: TreeNode[] = raw.nodes.map((n, index) => ({
    index,
    parent: n[0],
    move: n[1],
    kind: KINDS[n[2]] ?? "search",
    ply: n[3],
    depth: n[4],
    alpha: n[5],
    beta: n[6],
    score: n[7],
    reason: n[8],
    legal: n[9],
    stop: n[10],
    children: [],
    size: 1,
  }));
  const roots: number[] = [];
  for (const n of nodes) {
    if (n.parent >= 0 && nodes[n.parent]) nodes[n.parent]!.children.push(n.index);
    else roots.push(n.index);
  }
  // Children come after their parent: sizes add up from the end.
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i]!;
    if (n.parent >= 0 && nodes[n.parent]) nodes[n.parent]!.size += n.size;
  }
  return { fen: raw.fen, depth: raw.depth, best: raw.best, searchNodes: raw.searchNodes ?? 0, total: raw.total, truncated: raw.truncated, nodes, roots, label: label ?? raw.label };
}

/** The tree as a file (the same JSON the engine prints). */
export function treeToJson(t: SearchTree): string {
  return JSON.stringify({
    v: 1,
    label: t.label,
    fen: t.fen,
    depth: t.depth,
    best: t.best,
    searchNodes: t.searchNodes,
    total: t.total,
    truncated: t.truncated,
    nodes: t.nodes.map((n) => [n.parent, n.move, KINDS.indexOf(n.kind), n.ply, n.depth, n.alpha, n.beta, n.score, n.reason, n.legal, n.stop]),
  });
}

/** The engine's score constants (score.rs). */
const INF = 32_000;
const MATE = 31_000;
const MATE_BOUND = MATE - 128;

/** A score as people read it: "+0.35", "−1.20", "mate in 3", "∞". */
export function scoreText(cp: number): string {
  if (cp >= INF) return "∞";
  if (cp <= -INF) return "−∞";
  if (Math.abs(cp) >= MATE_BOUND) {
    const moves = Math.max(1, Math.ceil((MATE - Math.abs(cp)) / 2));
    return cp > 0 ? `mate in ${moves}` : `mated in ${moves}`;
  }
  const p = cp / 100;
  return `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p).toFixed(2)}`;
}

/** The FEN after a null move: the other side to move, no en passant square. */
function nullMove(fen: string): string {
  const f = fen.split(" ");
  f[1] = f[1] === "w" ? "b" : "w";
  f[3] = "-";
  if (f[1] === "w") f[5] = String(Number(f[5] ?? 1) + 1);
  return f.join(" ");
}

/** Positions and move names of a tree's nodes, worked out when asked for. */
export class TreePositions {
  private readonly fens = new Map<number, string>();
  private readonly sans = new Map<number, string>();

  constructor(private readonly tree: SearchTree) {}

  fen(i: number): string {
    const known = this.fens.get(i);
    if (known) return known;
    // Walk up to a known position, then play the moves down again.
    const path: number[] = [];
    let k = i;
    while (k >= 0 && !this.fens.has(k)) {
      path.push(k);
      k = this.tree.nodes[k]!.parent;
    }
    let fen = k >= 0 ? this.fens.get(k)! : this.tree.fen;
    for (const n of path.reverse()) {
      const node = this.tree.nodes[n]!;
      if (node.move && node.kind !== "skipped") {
        if (node.move === "0000") {
          fen = nullMove(fen);
          this.sans.set(n, "null move");
        } else {
          const c = new Chess(fen);
          const san = playUci(c, node.move);
          this.sans.set(n, san ?? node.move);
          if (san) fen = c.fen();
        }
      }
      this.fens.set(n, fen);
    }
    return fen;
  }

  /** The move that leads to node `i`, in SAN. */
  san(i: number): string {
    const n = this.tree.nodes[i]!;
    if (!n.move) return n.parent < 0 ? "root" : "?";
    if (n.kind === "skipped") {
      const parentFen = n.parent >= 0 ? this.fen(n.parent) : this.tree.fen;
      const c = new Chess(parentFen);
      return playUci(c, n.move) ?? n.move;
    }
    if (!this.sans.has(i)) this.fen(i);
    return this.sans.get(i) ?? n.move;
  }

  /** The moves from the root to node `i`, in SAN. */
  line(i: number): string[] {
    const out: string[] = [];
    for (let k = i; k >= 0; k = this.tree.nodes[k]!.parent) {
      if (this.tree.nodes[k]!.move) out.push(this.san(k));
    }
    return out.reverse();
  }
}

/** How a node's depth compares with its parent's: reduced or extended, in plies. */
export function depthChange(t: SearchTree, n: TreeNode): number {
  if (n.parent < 0 || n.kind !== "search" || n.move === "0000") return 0;
  const p = t.nodes[n.parent]!;
  if (p.kind !== "search") return 0;
  return n.depth - (p.depth - 1);
}

/** The same move searched again right after itself under the same parent (a re-search). */
export function isResearch(t: SearchTree, n: TreeNode): boolean {
  if (n.parent < 0) return false;
  const sib = t.nodes[n.parent]!.children;
  const at = sib.indexOf(n.index);
  return at > 0 && t.nodes[sib[at - 1]!]!.move === n.move;
}

export interface ReasonCount {
  reason: string;
  nodes: number;
}

export interface TreeSummary {
  nodes: number;
  search: number;
  quiescence: number;
  skipped: number;
  /** Nodes per ply. */
  perPly: number[];
  /** What ended the nodes, most first. */
  endings: ReasonCount[];
  /** Nodes where the remaining moves were not searched, by what stopped them. */
  stops: ReasonCount[];
  maxPly: number;
}

export function summarize(t: SearchTree): TreeSummary {
  const ends = new Map<string, number>();
  const stops = new Map<string, number>();
  const perPly: number[] = [];
  let search = 0;
  let quiescence = 0;
  let skipped = 0;
  for (const n of t.nodes) {
    if (n.kind === "skipped") {
      skipped++;
      stops.set(n.reason, (stops.get(n.reason) ?? 0) + 1);
      continue;
    }
    if (n.kind === "search") search++;
    else quiescence++;
    perPly[n.ply] = (perPly[n.ply] ?? 0) + 1;
    ends.set(n.reason, (ends.get(n.reason) ?? 0) + 1);
    if (n.stop >= 0 && n.reason !== "cutoff" && n.reason !== "all") stops.set(n.reason, (stops.get(n.reason) ?? 0) + 1);
  }
  const sorted = (m: Map<string, number>) => [...m].map(([reason, nodes]) => ({ reason, nodes })).sort((a, b) => b.nodes - a.nodes);
  return {
    nodes: t.nodes.length,
    search,
    quiescence,
    skipped,
    perPly: Array.from(perPly, (v) => v ?? 0),
    endings: sorted(ends),
    stops: sorted(stops),
    maxPly: perPly.length - 1,
  };
}

/** Names of what ended a node, for people. `label` names blocks by id. */
export function reasonText(reason: string, n: TreeNode | null, label: (id: string) => string | null): string {
  switch (reason) {
    case "cutoff":
      return n && n.stop >= 0 ? `Beta cutoff after move ${n.stop + 1}: the rest is not needed` : "Beta cutoff";
    case "all":
      return "Searched all moves";
    case "stand_pat":
      return "Stand pat: the position is already good enough without a capture";
    case "eval":
      return "Evaluated: the search depth is used up";
    case "quiescence":
      return "Quiescence search";
    case "mate":
      return "Checkmate";
    case "no_moves":
      return n && n.score < 0 ? "Checkmate: no legal moves" : "Stalemate: no legal moves";
    case "stopped":
      return "Stopped";
    case "search":
      return "The search itself";
    default: {
      const name = label(reason) ?? reason;
      if (n && n.stop >= 0) return `${name}: the moves after move ${n.stop + 1} were not searched`;
      if (n && n.kind === "skipped") return `Skipped by ${name}`;
      return name;
    }
  }
}

/** A short tag for the tree's rows. */
export function reasonTag(reason: string, label: (id: string) => string | null): string {
  const short: Record<string, string> = {
    cutoff: "cutoff",
    all: "all moves",
    stand_pat: "stand pat",
    eval: "eval",
    quiescence: "quiescence",
    mate: "mate",
    no_moves: "no moves",
    stopped: "stopped",
    search: "search",
  };
  return short[reason] ?? label(reason) ?? reason;
}
