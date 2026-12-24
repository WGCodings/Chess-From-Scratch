// Builds the engines the "write your own block" tutorials start from, with
// and without the block the tutorial has you type, and runs bench on each:
// the code in the tutorials must compile.
//
//   npm run check:tutorials -w @cfs/codegen
//
// To see what the blocks gain, play the pairs with fastchess (the programs
// are printed at the end).

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { generateProject, tutorialWorkspace, type Workspace } from "../src/index";
import { withBlock } from "../src/scenarios";
const CENTRE = `//! ---
//! id: centre_control
//! label: Centre control
//! slot: eval
//! description: Pieces in the centre control more squares.
//! params:
//!   CENTRE_BONUS: S = S(20, 0) "Bonus"
//! ---

// @hook eval
// Pieces in the centre control more squares: give them a bonus.
let centre = Square::D4.bitboard() | Square::E4.bitboard() | Square::D5.bitboard() | Square::E5.bitboard();
let white = (board.colors(Color::White) & centre).len() as i32;
let black = (board.colors(Color::Black) & centre).len() as i32;
score += CENTRE_BONUS * (white - black);
`;
const NMP = `//! ---
//! id: my_null_move_pruning
//! label: My null move pruning
//! slot: pruning
//! description: Lets the opponent move twice; if we still beat beta, stop here.
//! params:
//!   NULL_MIN_DEPTH: i32 = 3 (1..8) "From depth"
//!   NULL_REDUCTION: i32 = 3 (1..6) "Reduction"
//! ---

// @hook pruning
// Null move pruning: pass, and let the opponent move twice. If a shallow search still beats
// beta, this position is so good that the opponent will avoid it: stop here.
if !pv_node
    && !in_check
    && depth >= NULL_MIN_DEPTH
    && static_eval >= beta
    && !pos.last_move_was_null()
    && has_non_pawn_material(&board, stm)
{
    pos.make_null();
    let score = -self.negamax(pos, depth - 1 - NULL_REDUCTION, ply + 1, -beta, -beta + 1);
    pos.unmake();
    if score >= beta {
        return beta;
    }
}
`;
const out = process.argv[2] ?? mkdtempSync(join(tmpdir(), "cfs-tutorials-"));
const build = (name: string, ws: Workspace) => {
  ws.engine.name = name;
  const dir = join(out, name);
  for (const f of generateProject(ws)) {
    mkdirSync(dirname(join(dir, f.path)), { recursive: true });
    writeFileSync(join(dir, f.path), f.contents);
  }
  execFileSync("cargo", ["build", "--release", "--quiet"], { cwd: dir, stdio: "inherit", env: { ...process.env, CARGO_TARGET_DIR: join(out, "target") } });
  const program = join(out, "target", "release", name);
  const bench = execFileSync(program, ["bench"]).toString().trim().split("\n").pop();
  console.log(`ok   ${name}: ${bench}  (${program})`);
};
build("evalbase", tutorialWorkspace("eval"));
build("evalcentre", withBlock(tutorialWorkspace("eval"), "centre_control", "eval", CENTRE));
build("searchbase", tutorialWorkspace("search"));
build("searchnmp", withBlock(tutorialWorkspace("search"), "my_null_move_pruning", "pruning", NMP));
console.log("All tutorial engines build.");
