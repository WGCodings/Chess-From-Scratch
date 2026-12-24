// Builds the trace build (for the Tree view) of several engines and checks
// that `tree` prints a well-formed search tree.
//
//   npm run check:trace -w @cfs/codegen
//
// Needs cargo on PATH. One shared target directory keeps it quick.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { generateProject, referenceWorkspace, starterWorkspace, toCrateName, type Workspace } from "../src/index";
import { bareAb, withBlock } from "../src/scenarios";

const LMP = `//! ---
//! id: my_lmp
//! label: My late move pruning
//! slot: move_loop
//! params:
//!   LMP_DEPTH: i32 = 3 (1..8) "Up to depth"
//!   LMP_MOVES: usize = 6 (1..64) "After move #"
//! ---

// @hook move_loop
// Late move pruning: near the leaves, after enough quiet moves, skip the rest.
if !pv_node && !in_check && depth <= LMP_DEPTH && quiet && i + 1 >= LMP_MOVES && best_score > -MATE_BOUND {
    break;
}
`;

const SKIP = `//! ---
//! id: skipper
//! label: Skipper
//! slot: extensions
//! ---

// @hook extensions
// Test only: skips the last legal move at the root.
if ply == 0 && i == 3 {
    pos.unmake();
    continue;
}
`;

function engines(): Workspace[] {
  const ref = referenceWorkspace();
  ref.engine.name = "trace reference";
  const starter = starterWorkspace();
  starter.engine.name = "trace starter";
  const lmp = withBlock(bareAb(), "my_lmp", "move_loop", LMP);
  lmp.engine.name = "trace lmp";
  const skip = withBlock(bareAb(), "skipper", "extensions", SKIP);
  skip.engine.name = "trace skip";
  return [ref, starter, lmp, skip];
}

const root = mkdtempSync(join(tmpdir(), "cfs-trace-"));
const target = join(root, "target");
let failed = 0;
for (const ws of engines()) {
  const dir = join(root, toCrateName(ws.engine.name));
  for (const f of generateProject(ws, { trace: true })) {
    mkdirSync(dirname(join(dir, f.path)), { recursive: true });
    writeFileSync(join(dir, f.path), f.contents);
  }
  try {
    execFileSync("cargo", ["build", "--release", "--quiet"], { cwd: dir, stdio: "inherit", env: { ...process.env, CARGO_TARGET_DIR: target } });
    const out = execFileSync(join(target, "release", toCrateName(ws.engine.name)), {
      input: "position startpos moves e2e4 e7e5\ntree depth 4 nodes 20000\nquit\n",
    }).toString();
    const line = out.split("\n").find((l) => l.startsWith("tree "));
    if (!line) throw new Error(`no tree line in:\n${out}`);
    const tree = JSON.parse(line.slice(5)) as { nodes: unknown[][]; total: number; depth: number; best: string };
    const roots = tree.nodes.filter((n) => n[0] === -1);
    const reasons = new Map<string, number>();
    for (const n of tree.nodes) reasons.set(n[8] as string, (reasons.get(n[8] as string) ?? 0) + 1);
    if (!roots.length || !tree.best) throw new Error("no root or best move");
    console.log(`ok   ${ws.engine.name}: ${tree.nodes.length} nodes (total ${tree.total}), best ${tree.best}, ${JSON.stringify(Object.fromEntries(reasons))}`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${ws.engine.name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}
process.exit(failed ? 1 : 0);
