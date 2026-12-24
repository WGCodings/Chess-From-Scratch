/**
 * The trace build: the same engine, with a recorder in its search, for the
 * Tree view. Your engine itself never has any of this: only the copy the
 * app builds to record a search tree is changed.
 *
 * `instrumentSearch` reads the generated search.rs line by line and adds
 * calls into `src/trace.rs` around the places a search node starts and ends:
 *
 * - the start of `negamax` and `qsearch`: a node starts;
 * - every `return x;` there, and the final `best_score`: the node ends, with
 *   the block whose code returned (from the `// @block` markers around it);
 * - `break;` in the move loop: the remaining moves are not searched (a beta
 *   cutoff, or a block such as late move pruning);
 * - `continue;` in the move loop: a move is skipped;
 * - `pos.make_move(mv)` and `pos.make_null()`: the move that leads to the
 *   next node.
 */

/** What a node's end is put down to when no block's code did it. */
const EXPRESSION_REASONS: [RegExp, string][] = [
  [/^stand_pat$/, "stand_pat"],
  [/^evaluate\(/, "eval"],
  [/^if in_check \{ -MATE/, "no_moves"],
  [/-MATE \+ ply/, "mate"],
  [/^self\.qsearch\(/, "quiescence"],
];

const BLOCK_OPEN = /^\s*\/\/ @block (\w+)\s*$/;
const BLOCK_END = /^\s*\/\/ @end (\w+)\s*$/;

/** `{` minus `}` on a line, ignoring comments, strings and char literals. */
function braceDelta(line: string): number {
  let d = 0;
  let inStr = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === "/" && line[i + 1] === "/") break;
    if (c === '"') inStr = true;
    else if (c === "'" && line[i + 2] === "'") i += 2;
    else if (c === "{") d++;
    else if (c === "}") d--;
  }
  return d;
}

interface Scope {
  /** The line that opened it. */
  text: string;
  /** It is the loop over the node's moves. */
  moveLoop: boolean;
  /** Another loop (a `break` there is not about the moves). */
  loop: boolean;
  /** `mv` exists here (the move loop picked its move). */
  hasMove: boolean;
}

/** Adds the recorder calls to a generated search.rs. */
export function instrumentSearch(source: string): string {
  const lines = source.split("\n");
  // Which `for` lines are the move loop: those whose body makes a move.
  const moveLoops = new Set<number>();
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*for \w+ in 0\.\.moves\.len\(\) \{/.test(lines[i]!)) continue;
    let depth = 0;
    for (let j = i; j < lines.length; j++) {
      depth += braceDelta(lines[j]!);
      if (/\bpos\.make_move\(/.test(lines[j]!)) moveLoops.add(i);
      if (depth <= 0 && j > i) break;
    }
  }

  const out: string[] = [];
  const regions: string[] = [];
  let fn: { kind: 0 | 1; scopes: Scope[]; started: boolean; sig: string } | null = null;
  const reasonHere = () => regions.at(-1) ?? "search";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const indent = /^\s*/.exec(line)![0];
    const open = BLOCK_OPEN.exec(line);
    const end = BLOCK_END.exec(line);
    if (open) regions.push(open[1]!);
    if (end) {
      const at = regions.lastIndexOf(end[1]!);
      if (at >= 0) regions.splice(at, 1);
    }

    if (!fn) {
      const m = /^\s*fn (negamax|qsearch)\(/.exec(line);
      if (m) fn = { kind: m[1] === "qsearch" ? 1 : 0, scopes: [], started: false, sig: "" };
    }
    if (fn && !fn.started) {
      fn.sig += line;
      out.push(line);
      if (/\{\s*$/.test(line) && /->/.test(fn.sig)) {
        fn.started = true;
        fn.scopes.push({ text: line, moveLoop: false, loop: false, hasMove: false });
        const window = /\balpha\b/.test(fn.sig) ? "alpha, beta" : "-INF, INF";
        const depth = fn.kind === 1 ? "0" : "depth";
        out.push(`${indent}    crate::trace::enter(pos.board(), ${fn.kind}, ${depth}, ply, ${window});`);
      }
      continue;
    }
    if (!fn) {
      out.push(line);
      continue;
    }

    const t = line.trim();
    const scopes = fn.scopes;
    const inner = [...scopes].reverse().find((s) => s.loop || s.moveLoop);
    const inMoveLoop = !!inner?.moveLoop;

    if (t.startsWith("return ") || t === "return") {
      // The statement may run over several lines: up to the one ending in `;`.
      let last = i;
      while (last < lines.length - 1 && !lines[last]!.trimEnd().endsWith(";")) last++;
      const stmt = lines.slice(i, last + 1).join("\n");
      const expr = stmt.trim().replace(/^return\s+/, "").replace(/;\s*$/, "").trim();
      const prev = out.slice().reverse().find((l) => l.trim() && !l.trim().startsWith("//"))?.trim() ?? "";
      let reason = EXPRESSION_REASONS.find(([re]) => re.test(expr))?.[1] ?? reasonHere();
      if (expr === "0" && /self\.stopped/.test(prev)) reason = "stopped";
      const wrappedStmt = stmt.replace(/return\s+/, "return crate::trace::exit(").replace(/;\s*$/, `, "${reason}");`);
      wrappedStmt.split("\n").forEach((l) => out.push(l));
      for (let k = i; k <= last; k++) applyBraces(scopes, lines[k]!);
      i = last;
      continue;
    }
    if (t === "break;" && inMoveLoop) {
      const cutoff = [...scopes].reverse().some((s) => /score >= beta/.test(s.text));
      out.push(`${indent}{ crate::trace::stop(i, "${cutoff ? "cutoff" : reasonHere()}"); break; }`);
      continue;
    }
    if (t === "continue;" && inMoveLoop) {
      out.push(
        inner!.hasMove
          ? `${indent}{ crate::trace::skip(pos.board(), mv, "${reasonHere()}"); continue; }`
          : `${indent}{ crate::trace::skip_any("${reasonHere()}"); continue; }`,
      );
      continue;
    }
    if (/^pos\.make_move\(mv\);/.test(t) && inMoveLoop) out.push(`${indent}crate::trace::play(pos.board(), mv);`);
    if (/^pos\.make_null\(\);/.test(t)) out.push(`${indent}crate::trace::play_null();`);
    if (/^let mv = moves\.(pick|get)\(i\);/.test(t) && inner?.moveLoop) inner.hasMove = true;

    // The final `best_score` of the function: the node ends after its moves.
    const closesFn = scopes.length === 1 && /^\s*\}\s*$/.test(lines[i + 1] ?? "");
    if (closesFn && /^best_score$/.test(t)) {
      out.push(`${indent}crate::trace::exit(best_score, "")`);
      continue;
    }

    out.push(line);
    if (/^\s*for \w+ in 0\.\.moves\.len\(\) \{/.test(line) && moveLoops.has(i)) {
      scopes.push({ text: line, moveLoop: true, loop: false, hasMove: false });
      applyBraces(scopes, line, 1);
    } else if (/^\s*(for .* in .*|while .*|loop)\s*\{\s*$/.test(line)) {
      scopes.push({ text: line, moveLoop: false, loop: true, hasMove: false });
      applyBraces(scopes, line, 1);
    } else {
      applyBraces(scopes, line);
    }
    if (scopes.length === 0) fn = null;
  }
  return out.join("\n");
}

/** Opens and closes scopes for the braces of a line (`skip` braces already counted). */
function applyBraces(scopes: Scope[], line: string, skip = 0): void {
  let d = braceDelta(line) - skip;
  while (d > 0) {
    scopes.push({ text: line, moveLoop: false, loop: false, hasMove: false });
    d--;
  }
  while (d < 0 && scopes.length) {
    scopes.pop();
    d++;
  }
}

/** Adds the `tree` command to a generated uci.rs. */
export function instrumentUci(source: string): string {
  const anchor = /^(\s*)"d" => /m;
  const m = anchor.exec(source);
  if (!m) return source;
  const ind = m[1]!;
  const arm = [
    `${ind}// Trace build only: \`tree depth <n> [nodes <max>]\` searches the position and prints the`,
    `${ind}// search tree as one line of JSON, for the Tree view of Chess From Scratch.`,
    `${ind}"tree" => {`,
    `${ind}    wait(&mut thread, &mut engine);`,
    `${ind}    let arg = |name: &str| tokens.iter().position(|&t| t == name).and_then(|k| tokens.get(k + 1)).and_then(|v| v.parse::<i64>().ok());`,
    `${ind}    let depth = arg("depth").unwrap_or(4).clamp(1, 64) as i32;`,
    `${ind}    let max = arg("nodes").unwrap_or(50_000).clamp(1, 2_000_000) as usize;`,
    `${ind}    crate::trace::start(max);`,
    `${ind}    let e = engine.as_mut().unwrap();`,
    `${ind}    let result = e.search(&pos, TimeManager::fixed_depth(depth), Arc::new(AtomicBool::new(false)), false);`,
    `${ind}    let best = result.best_move.map(|mv| display_uci_move(pos.board(), mv).to_string()).unwrap_or_default();`,
    `${ind}    println!("tree {}", crate::trace::finish(&pos.board().to_string(), depth, &best, result.nodes));`,
    `${ind}}`,
  ];
  return source.slice(0, m.index) + arm.join("\n") + "\n" + source.slice(m.index);
}

/** `src/trace.rs` of the trace build. */
export const TRACE_RS = `//! Records the search as a tree, for the Tree view of Chess From Scratch.
//! Only the trace build has this file; your engine itself does not.

#![allow(dead_code)]

use std::cell::RefCell;

use cozy_chess::util::display_uci_move;
use cozy_chess::{Board, Move};

struct Node {
    parent: i32,
    mv: String,
    /// 0 = negamax, 1 = quiescence, 2 = a move that was skipped.
    kind: u8,
    ply: usize,
    depth: i32,
    alpha: i32,
    beta: i32,
    score: i32,
    reason: &'static str,
    legal: u32,
    children: u32,
    /// The move number after which the remaining moves were not searched, or -1.
    stop: i32,
    stop_reason: &'static str,
    done: bool,
    /** The move of the last child, for re-searches of the same move. */
    last_mv: String,
}

#[derive(Default)]
struct Tracer {
    on: bool,
    max: usize,
    nodes: Vec<Node>,
    stack: Vec<i32>,
    pending: Option<String>,
    total: u64,
    root_depth: i32,
}

thread_local! {
    static T: RefCell<Tracer> = RefCell::new(Tracer::default());
}

pub fn start(max: usize) {
    T.with(|t| {
        *t.borrow_mut() = Tracer {
            on: true,
            max,
            root_depth: i32::MIN,
            ..Tracer::default()
        }
    });
}

/// The move about to be played; the next node starts with it.
pub fn play(board: &Board, mv: Move) {
    T.with(|t| {
        let mut t = t.borrow_mut();
        if t.on {
            t.pending = Some(display_uci_move(board, mv).to_string());
        }
    });
}

/// A null move is about to be played.
pub fn play_null() {
    T.with(|t| {
        let mut t = t.borrow_mut();
        if t.on {
            t.pending = Some("0000".to_string());
        }
    });
}

pub fn enter(board: &Board, kind: u8, depth: i32, ply: usize, alpha: i32, beta: i32) {
    T.with(|t| {
        let mut t = t.borrow_mut();
        if !t.on {
            return;
        }
        let pending = t.pending.take();
        // A new, deeper iteration at the root: keep only the deepest one.
        if ply == 0 && t.stack.is_empty() && kind == 0 && depth > t.root_depth {
            t.nodes.clear();
            t.total = 0;
            t.root_depth = depth;
        }
        // Negamax at depth 0 that goes into quiescence: one node.
        if kind == 1 {
            if let Some(&top) = t.stack.last() {
                if top >= 0 {
                    let n = &mut t.nodes[top as usize];
                    if n.kind == 0 && n.depth <= 0 && n.children == 0 && !n.done && n.ply == ply {
                        n.kind = 1;
                        t.stack.push(top);
                        return;
                    }
                }
            }
        }
        t.total += 1;
        if t.nodes.len() >= t.max {
            t.stack.push(-1);
            return;
        }
        let parent = t.stack.last().copied().unwrap_or(-1);
        // No move played since the last child: the same move searched again (a re-search).
        let mv = match (pending, parent >= 0) {
            (Some(mv), _) => mv,
            (None, true) => t.nodes[parent as usize].last_mv.clone(),
            (None, false) => String::new(),
        };
        if parent >= 0 {
            let p = &mut t.nodes[parent as usize];
            p.children += 1;
            p.last_mv = mv.clone();
        }
        let mut legal = 0;
        board.generate_moves(|moves| {
            legal += moves.len() as u32;
            false
        });
        let idx = t.nodes.len() as i32;
        t.nodes.push(Node {
            parent,
            mv,
            kind,
            ply,
            depth,
            alpha,
            beta,
            score: 0,
            reason: "",
            legal,
            children: 0,
            stop: -1,
            stop_reason: "",
            done: false,
            last_mv: String::new(),
        });
        t.stack.push(idx);
    });
}

/// The node ends with \`score\`; \`reason\` is the block whose code ended it ("" = after its moves).
pub fn exit(score: i32, reason: &'static str) -> i32 {
    T.with(|t| {
        let mut t = t.borrow_mut();
        if !t.on {
            return;
        }
        let Some(idx) = t.stack.pop() else { return };
        if idx < 0 {
            return;
        }
        let n = &mut t.nodes[idx as usize];
        if n.done {
            return;
        }
        n.done = true;
        n.score = score;
        n.reason = if !reason.is_empty() {
            reason
        } else if n.stop >= 0 {
            n.stop_reason
        } else {
            "all"
        };
    });
    score
}

/// The remaining moves after move number \`i\` are not searched.
pub fn stop(i: usize, reason: &'static str) {
    T.with(|t| {
        let mut t = t.borrow_mut();
        if !t.on {
            return;
        }
        if let Some(&idx) = t.stack.last() {
            if idx >= 0 {
                let n = &mut t.nodes[idx as usize];
                n.stop = i as i32;
                n.stop_reason = reason;
            }
        }
    });
}

/// A move is skipped without being searched.
pub fn skip(board: &Board, mv: Move, reason: &'static str) {
    let name = display_uci_move(board, mv).to_string();
    add_skip(name, reason);
}

/// A move is skipped (which one is not known here).
pub fn skip_any(reason: &'static str) {
    add_skip(String::new(), reason);
}

fn add_skip(mv: String, reason: &'static str) {
    T.with(|t| {
        let mut t = t.borrow_mut();
        if !t.on || t.nodes.len() >= t.max {
            return;
        }
        let Some(&parent) = t.stack.last() else { return };
        if parent < 0 {
            return;
        }
        let ply = t.nodes[parent as usize].ply + 1;
        t.nodes[parent as usize].children += 1;
        t.nodes.push(Node {
            parent,
            mv,
            kind: 2,
            ply,
            depth: 0,
            alpha: 0,
            beta: 0,
            score: 0,
            reason,
            legal: 0,
            children: 0,
            stop: -1,
            stop_reason: "",
            done: true,
            last_mv: String::new(),
        });
    });
}

/// The tree as JSON, and the recorder switched off.
pub fn finish(fen: &str, depth: i32, best: &str, nodes: u64) -> String {
    T.with(|t| {
        let mut t = t.borrow_mut();
        t.on = false;
        let mut out = String::with_capacity(64 + t.nodes.len() * 48);
        out.push_str(&format!(
            "{{\\"v\\":1,\\"fen\\":\\"{fen}\\",\\"depth\\":{depth},\\"best\\":\\"{best}\\",\\"searchNodes\\":{nodes},\\"total\\":{},\\"truncated\\":{},\\"nodes\\":[",
            t.total,
            t.total as usize > t.nodes.len()
        ));
        for (i, n) in t.nodes.iter().enumerate() {
            if i > 0 {
                out.push(',');
            }
            out.push_str(&format!(
                "[{},\\"{}\\",{},{},{},{},{},{},\\"{}\\",{},{}]",
                n.parent, n.mv, n.kind, n.ply, n.depth, n.alpha, n.beta, n.score, n.reason, n.legal, n.stop
            ));
        }
        out.push_str("]}");
        t.nodes.clear();
        out
    })
}
`;
