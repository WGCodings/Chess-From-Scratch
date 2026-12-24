import { describe, expect, it } from "vitest";
import { generateProject, referenceWorkspace, starterWorkspace } from "./index";
import { bareAb, withBlock } from "./scenarios";

const file = (files: { path: string; contents: string }[], path: string) => files.find((f) => f.path === path)!.contents;

describe("the trace build", () => {
  it("leaves the normal build alone", () => {
    const files = generateProject(referenceWorkspace());
    expect(files.some((f) => f.path === "src/trace.rs")).toBe(false);
    expect(file(files, "src/search.rs")).not.toContain("trace::");
  });

  it("records nodes, their ends and moves in negamax and quiescence", () => {
    const files = generateProject(referenceWorkspace(), { trace: true });
    const search = file(files, "src/search.rs");
    expect(search).toContain("crate::trace::enter(pos.board(), 0, depth, ply, alpha, beta);");
    expect(search).toContain("crate::trace::enter(pos.board(), 1, 0, ply, alpha, beta);");
    expect(search).toContain('return crate::trace::exit(static_eval, "reverse_futility_pruning");');
    expect(search).toContain('return crate::trace::exit(stand_pat, "stand_pat");');
    expect(search).toContain('{ crate::trace::stop(i, "cutoff"); break; }');
    expect(search).toContain("crate::trace::play_null();");
    expect(search).toContain('crate::trace::exit(best_score, "")');
    // Every `return` in the search functions is recorded.
    const body = search.slice(search.indexOf("fn negamax("), search.indexOf("fn lmr_table"));
    expect(body.split("\n").filter((l) => /^\s*return (?!crate::trace::exit)/.test(l))).toEqual([]);
    expect(file(files, "src/main.rs")).toContain("mod trace;");
    expect(file(files, "src/uci.rs")).toContain('"tree" => {');
  });

  it("puts a block's break and continue down to that block", () => {
    const lmp = `//! ---
//! id: my_lmp
//! label: My LMP
//! slot: move_loop
//! ---

// @hook move_loop
if !pv_node && quiet && i > 5 {
    break;
}
`;
    const search = file(generateProject(withBlock(bareAb(), "my_lmp", "move_loop", lmp), { trace: true }), "src/search.rs");
    expect(search).toContain('{ crate::trace::stop(i, "my_lmp"); break; }');
  });

  it("works without alpha-beta and needs a negamax search", () => {
    const search = file(generateProject(starterWorkspace(), { trace: true }), "src/search.rs");
    expect(search).toContain("crate::trace::enter(pos.board(), 0, depth, ply, -INF, INF);");
    const random = starterWorkspace();
    random.search.kind = "random_mover";
    expect(() => generateProject(random, { trace: true })).toThrow(/Negamax/);
  });
});
