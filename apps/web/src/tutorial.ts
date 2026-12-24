/**
 * The beginner tutorial: build a first engine (a random mover) from an empty
 * canvas, read its code, open it in VS Code or export it, build it with cargo
 * and play against it. Optional: offered once, and always in the top bar.
 */

import { parseBlock, type Workspace } from "@cfs/codegen";
import { isDesktop } from "./platform";

export interface TutorialHost {
  workspace(): Workspace | null;
  /** An Engine block is on the canvas. */
  hasEngine(): boolean;
  engineName(): string;
  /** The Cargo name of the engine, which is also the program's name. */
  crateName(): string;
  activeFile(): string;
  folderLinked(): boolean;
  canLinkFolders(): boolean;
  exported(): boolean;
  /** Empties the canvas (asks first when there is something on it). Returns false when cancelled. */
  clearCanvas(): boolean;
  /** Opens a file and highlights lines `from` (text on the first line) for `count` lines. */
  showLines(path: string, from: string, count: number): void;
  /** Removes the code highlight. */
  clearLines(): void;
  /** Desktop app: builds and starts the engine (▶ Run). */
  runEngine(): void;
  /** Desktop app: the engine is running. */
  engineRunning(): boolean;
  /** Desktop app: the engine has answered a `go` with a bestmove. */
  engineAnswered(): boolean;
  /** The open branch is not the main version. */
  onBranch(): boolean;
  /** The Branches panel is open. */
  branchesOpen(): boolean;
  /** The Tests view is open. */
  testsOpen(): boolean;
  /** Status of the newest test ("running", "passed", ...), if any. */
  lastTestStatus(): string | null;
  /** The newest test was of the open branch. */
  lastTestIsOfBranch(): boolean;
  /** The main version (not a branch). */
  mainWorkspace(): Workspace | null;
  /** Starts over from a random mover (asks first when there is work). Returns false when cancelled. */
  startFromRandomMover(): Promise<boolean>;
  /** Starts over from a tutorial's prepared engine (asks first). Returns false when cancelled. */
  startFrom(kind: "eval" | "search"): Promise<boolean>;
  /** The text in the open block editor (not saved yet), or null when it is closed. */
  editorSource(): string | null;
  /** Your newest own block (not a version of a built-in one) placed in `slot`. */
  placedCustom(slot: string): { id: string; label: string; source: string } | null;
  /** The Tree view is open. */
  treeOpen(): boolean;
  /** What ended nodes in the tree on screen (block ids and reasons); empty without a tree. */
  treeReasons(): string[];
}

interface Step {
  title: string;
  /** HTML. */
  body: (h: TutorialHost) => string;
  /** Element to point at (CSS selector), if any. */
  target?: string;
  /** The step is done when this is true; without it, Next is always enabled. */
  done?: (h: TutorialHost) => boolean;
  /** What to do when the step opens (open a file, highlight code). */
  enter?: (h: TutorialHost) => void;
  /** A button that does something for the user. */
  action?: { label: string; run: (h: TutorialHost) => void };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Puts text on the clipboard; falls back to the old way where the clipboard API is missing. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

/** A block of code to type or copy. The text is plain: `<`, `>` and `&` are shown as they are. */
const code = (lines: string) => `<pre class="tut-cmd"><button type="button" class="tut-copy" title="Copy">Copy</button><code>${esc(lines)}</code></pre>`;

/** On the website: export the project and build it in a terminal. */
const WEB_RUN: Step[] = [
  {
    title: "8. Get the project onto your computer",
    target: "#link-folder:not([hidden]), #export",
    body: (h) =>
      `${
        h.canLinkFolders()
          ? `<p><b>With VS Code (recommended):</b> open the <b>☰</b> menu, click <b>Link folder</b> and pick an empty folder. The app writes the project there and keeps it in sync: open that folder in VS Code (<i>File &gt; Open Folder</i>), and changes you save there come back here as blocks.</p><p><b>Or:</b> click <b>Export Rust project</b> to download a zip, and unzip it.</p>`
          : `<p>Click <b>Export Rust project</b> to download a zip, and unzip it. (In Chrome or Edge you could also <b>Link folder</b> to keep a folder in sync for VS Code.)</p>`
      }`,
    done: (h) => h.folderLinked() || h.exported(),
  },
  {
    title: "9. Install Rust (once)",
    body: () =>
      `<p>To build the engine you need Rust. If <code>cargo --version</code> already works in a terminal, skip this step.</p>
       <p>Otherwise install it from <a href="https://rustup.rs" target="_blank" rel="noopener">rustup.rs</a> (on Windows, run <code>rustup-init.exe</code> and accept the defaults), then open a <b>new</b> terminal and check:</p>
       ${code("cargo --version")}`,
  },
  {
    title: "10. Build it",
    body: (h) =>
      `<p>Open a terminal in the project folder (in VS Code: <i>Terminal &gt; New Terminal</i>) and build the fast version:</p>
       ${code("cargo build --release")}
       <p>The first build downloads cozy-chess and takes a minute. Your engine is then <code>target/release/${esc(h.crateName())}</code> (on Windows <code>target\\release\\${esc(h.crateName())}.exe</code>).</p>`,
  },
  {
    title: "11. Talk to it",
    body: (h) =>
      `<p>Start your engine and type the UCI commands a chess program would send, one per line:</p>
       ${code(`cargo run --release
uci
position startpos
go
quit`)}
       <p>It answers <code>id name ${esc(h.engineName())}</code> and <code>uciok</code> to <code>uci</code>, and a random <code>bestmove</code> such as <code>bestmove g1f3</code> to <code>go</code>. You can also start the program directly: <code>./target/release/${esc(h.crateName())}</code>.</p>`,
  },
  {
    title: "12. Play against it",
    body: (h) =>
      `<p>Add the engine to a chess program and play it:</p>
       <ul><li><a href="https://encroissant.org" target="_blank" rel="noopener">En Croissant</a>: <i>Engines &gt; Add new &gt; Local</i>, pick the file from step 10;</li>
       <li><a href="https://cutechess.com" target="_blank" rel="noopener">Cute Chess</a>: <i>Tools &gt; Settings &gt; Engines &gt; +</i>, then <i>Game &gt; New</i>;</li>
       <li>Arena: <i>Engines &gt; Install New Engine</i>.</li></ul>
       <p>The file is <code>${esc(h.crateName())}</code> in <code>target/release</code>. It should be easy to beat!</p>`,
  },
];

/** In the desktop app: Run builds and starts it. */
const DESKTOP_RUN: Step[] = [
  {
    title: "8. Install Rust (once)",
    body: () =>
      `<p>The app builds your engine with Rust. If you installed it before, skip this step.</p>
       <p>Otherwise install it from <a href="https://rustup.rs" target="_blank" rel="noopener">rustup.rs</a> (on Windows, run <code>rustup-init.exe</code> and accept the defaults), then close and open Chess From Scratch again.</p>`,
  },
  {
    title: "9. Run it",
    target: "#run-btn",
    body: () =>
      `<p>Click <b>▶ Run</b> at the top. The panel at the bottom opens: the app writes your project to a folder, builds it with <code>cargo build --release</code> and starts it.</p>
       <p>The first build downloads the chess library and takes a minute. When your engine answers <code>uciok</code>, it is running.</p>`,
    action: { label: "Run it for me", run: (h) => h.runEngine() },
    done: (h) => h.engineRunning(),
  },
  {
    title: "10. Talk to it",
    target: "#dock .dock-quick",
    body: (h) =>
      `<p>A chess program talks to your engine with UCI commands. Try them with the buttons, or type them in the box at the bottom:</p>
       <ul><li><b>position startpos</b>: the starting position;</li><li><b>go depth</b>: find a move. ${esc(h.engineName())} answers with a random <code>bestmove</code>, such as <code>bestmove g1f3</code>.</li></ul>
       <p>Paste a FEN in the long box and click <b>Set position</b> to try any position.</p>`,
    done: (h) => h.engineAnswered(),
  },
  {
    title: "11. Its folder",
    target: "#terminal-btn",
    body: (h) =>
      `<p>Your engine is a normal Rust project in a folder. <b>Folder</b> in the panel shows it; <b>Terminal</b> at the top opens a terminal there.</p>
       <p>The program is <code>target/release/${esc(h.crateName())}</code> in that folder (on Windows with <code>.exe</code>). Open the folder in VS Code to read and change the code.</p>`,
  },
  {
    title: "12. Play against it",
    body: (h) =>
      `<p>Add the engine to a chess program and play it:</p>
       <ul><li><a href="https://encroissant.org" target="_blank" rel="noopener">En Croissant</a>: <i>Engines &gt; Add new &gt; Local</i>;</li>
       <li><a href="https://cutechess.com" target="_blank" rel="noopener">Cute Chess</a>: <i>Tools &gt; Settings &gt; Engines &gt; +</i>, then <i>Game &gt; New</i>;</li>
       <li>Arena: <i>Engines &gt; Install New Engine</i>.</li></ul>
       <p>Pick <code>${esc(h.crateName())}</code> in the <code>target/release</code> folder from step 11. It should be easy to beat!</p>`,
  },
];

const STEPS: Step[] = [
  {
    title: "Your first chess engine",
    body: () =>
      `<p>In about ten minutes you build a real chess engine from nothing: one that plays a random legal move. It is the simplest engine there is, and every engine you make later should beat it.</p>
       <p>You will drag blocks, read the Rust code they make, build the engine with <code>cargo</code> and play against it in a chess program.</p>
       <p>The tutorial starts from an empty canvas. Save your current work first if you want to keep it.</p>`,
    action: { label: "Empty the canvas and start", run: (h) => h.clearCanvas() },
    done: (h) => !h.hasEngine() && !h.workspace(),
  },
  {
    title: "1. The Engine block",
    target: "#cat_engine",
    body: () =>
      `<p>Every engine starts with an <b>Engine</b> block. Click <b>Engine</b> in the drawer on the left and drag the <b>Engine</b> block onto the canvas.</p>
       <p>The drawer stays open while you drag; click the category again (or press Esc) to close it.</p>`,
    done: (h) => h.hasEngine(),
  },
  {
    title: "2. Give it a name",
    body: (h) =>
      `<p>Click the name field on the Engine block (it says <i>My Engine</i>) and type a name for your engine, and your own name as author.</p>
       <p>The name becomes the name of the program you will build: right now that is <code>${esc(h.crateName())}</code>.</p>`,
    done: (h) => h.engineName() !== "My Engine" && h.engineName().trim() !== "",
  },
  {
    title: "3. Plug in a search",
    target: "#cat_search",
    body: () =>
      `<p>An engine needs a way to pick a move. Open <b>Search</b> in the drawer and drag <b>Random mover</b> into the <b>search</b> slot of your Engine block, until it clicks into place.</p>
       <p>When it fits, Status on the right turns green: your engine is complete, and the code on the right changes with it.</p>`,
    done: (h) => h.workspace()?.search.kind === "random_mover",
  },
  {
    title: "4. Your engine is Rust code",
    target: '.tree-file[data-path="src/search.rs"]',
    body: () =>
      `<p>Everything you build here is real Rust, shown on the right as a project: the same files you will build in a moment.</p>
       <p>Click <code>src/search.rs</code> in the file tree to open the file that holds your Random mover.</p>`,
    done: (h) => h.activeFile() === "src/search.rs",
  },
  {
    title: "5. How it picks a move",
    enter: (h) => h.showLines("src/search.rs", "fn search(", 22),
    body: () =>
      `<p>The highlighted function runs when a chess program says <code>go</code>:</p>
       <ul><li><code>generate_moves</code> asks the <a href="https://docs.rs/cozy-chess" target="_blank" rel="noopener">cozy-chess</a> library for every legal move;</li>
       <li><code>self.next()</code> draws a random number, and the move at that position in the list is the <code>best_move</code>.</li></ul>
       <p>Lines between <code>// @block random_mover</code> and <code>// @end random_mover</code> belong to the Random mover block: remove the block and they are gone.</p>`,
  },
  {
    title: "6. How it talks to a chess program",
    enter: (h) => h.showLines("src/uci.rs", '"go" => {', 12),
    body: () =>
      `<p>Chess programs talk to engines in a text protocol called <b>UCI</b>. <code>src/uci.rs</code> reads their commands line by line: <code>uci</code>, <code>isready</code>, <code>position</code> and the highlighted <code>go</code>, which calls your search and answers <code>bestmove</code>.</p>
       <p>You will type these commands yourself in a minute.</p>`,
  },
  {
    title: "7. Where it starts",
    enter: (h) => h.showLines("src/main.rs", "fn main() {", 10),
    body: () =>
      `<p><code>src/main.rs</code> is where the program starts: the <code>mod</code> lines list its files, and <code>main</code> runs either <code>bench</code> (a speed test) or the UCI loop.</p>
       <p><code>Cargo.toml</code> names the program and its one library, cozy-chess. That is the whole project.</p>`,
  },
...(isDesktop ? DESKTOP_RUN : WEB_RUN),
  {
    title: "Done: you built a chess engine",
    body: () =>
      `<p>Next steps, one block at a time:</p>
       <ul><li>Swap Random mover for <b>Negamax search</b> and plug in a <b>Hand-crafted evaluation</b> with <b>Material</b>: now it looks ahead and counts pieces.</li>
       <li>Add <b>Iterative deepening</b>, then <b>Alpha-beta pruning</b>, and watch the engine get stronger; right-click any block and choose <i>Explain this block</i>.</li>
       <li>After each change, ${isDesktop ? "click <b>↻ Rebuild</b>" : "build again (step 10)"} and let the new version play the old one.</li></ul>
       <p>Next, the <b>branches and tests</b> tutorial (in the <b>☰</b> menu) turns this random mover into a real search, step by step, and proves it is stronger.</p>
       <p>The <a href="guide.html#Home" target="_blank" rel="noopener">guide</a> shows how to change blocks, make your own and build on them. Stuck, or have an idea? Click <b>Feedback</b> in the <b>☰</b> menu.</p>`,
  },
];

const searchBlocks = (ws: Workspace | null) => (ws ? Object.values(ws.search.slots).flat().map((b) => b.type) : []);

/** The second tutorial: from the random mover, a branch with Negamax and Material, tested and kept. */
const BRANCH_STEPS: Step[] = [
  {
    title: "Branches and tests",
    body: () =>
      `<p>Your random mover works, but it plays random moves. In this tutorial you make a better version <b>next to it</b>, in a branch, prove with a test that it is stronger, and keep it.</p>
       <p>That is how engine developers work: one idea at a time, each one tested.</p>
       ${isDesktop ? "" : "<p>On the website you can do everything except run the test: that needs the desktop app. You can follow along and skip that step.</p>"}`,
    action: { label: "Start from a random mover", run: (h) => void h.startFromRandomMover() },
    done: (h) => !h.onBranch() && h.workspace()?.search.kind === "random_mover",
  },
  {
    title: "1. Open Branches",
    target: "#branch-btn",
    body: () => `<p>Click <b>⑂ main</b> at the top. <i>main</i> is your engine as it is now. A branch is a copy you can change without touching it.</p>`,
    done: (h) => h.branchesOpen() || h.onBranch(),
  },
  {
    title: "2. Clone it",
    target: ".br-new",
    body: () => `<p>Type a name for the idea, for example <code>+ negamax</code>, and click <b>Clone "main"</b>.</p><p>You are now on the branch: the button at the top shows its name. <i>main</i> keeps the random mover.</p>`,
    done: (h) => h.onBranch(),
  },
  {
    title: "3. Search instead of guessing",
    target: ".blocklyToolboxCategory",
    body: () =>
      `<p>Close the panel (<b>Esc</b>). On the canvas, drag the <b>Random mover</b> block to the bin.</p>
       <p>Then open <b>Search</b> in the drawer and drag <b>Negamax search</b> into the empty search slot of the Engine block. Negamax looks a few moves ahead.</p>`,
    done: (h) => h.onBranch() && h.workspace()?.search.kind === "negamax",
  },
  {
    title: "4. Count the pieces",
    body: () =>
      `<p>Negamax needs to know who is better at the end of its search. Open <b>Evaluation</b> and drag <b>Hand-crafted evaluation</b> into the evaluation slot.</p>
       <p>Then drag <b>Material</b> into it: now the engine counts pieces, so it takes free pieces and keeps its own.</p>`,
    done: (h) => h.onBranch() && h.workspace()?.eval.kind === "hce" && !!h.workspace()?.eval.terms.some((t) => t.type === "material"),
  },
  {
    title: "5. Mind the clock",
    body: () =>
      `<p>Tests play fast games with a clock. Drag <b>Iterative deepening</b> (under <b>Search</b>) into the search's first slot: it searches 1 move deep, then 2, then 3… and stops in time.</p>
       <p>Without it the engine would search a fixed depth and lose games on time.</p>`,
    done: (h) => h.onBranch() && searchBlocks(h.workspace()).includes("iterative_deepening"),
  },
  {
    title: "6. What changed",
    target: "#branch-btn",
    body: () =>
      `<p>Open <b>⑂</b> again. Your branch lists what it changed: <code>− Random mover</code>, <code>+ Negamax search</code>, <code>+ Hand-crafted evaluation</code>, <code>+ Material</code>, <code>+ Iterative deepening</code>.</p>
       <p><b>Code changes</b> under it shows every line of Rust that changed, like a git diff.</p>`,
    done: (h) => h.onBranch() && h.branchesOpen(),
  },
  {
    title: "7. Open Tests",
    target: "#tests-btn",
    body: () => `<p>Close the panel and click <b>Tests</b> at the top. It is its own view; <b>Engine</b> takes you back to the blocks.</p>`,
    done: (h) => h.testsOpen(),
  },
  {
    title: "8. Start the test",
    target: ".ts-start",
    body: () =>
      isDesktop
        ? `<p>The test plays your branch (<b>New version</b>) against <i>main</i> (<b>Base version</b>). <i>What is tested</i> lists your changes.</p>
           <p>Pick <b>VSTC</b>: very short games, made for big changes like this one. Then click <b>▶ Start test</b>. The first time, the app downloads fastchess and an opening book.</p>`
        : `<p>In the desktop app you would pick <b>VSTC</b> and click <b>▶ Start test</b>: both versions are built and play each other. On the website, read the next step and click <b>Skip</b>.</p>`,
    done: (h) => h.lastTestIsOfBranch() && h.lastTestStatus() !== null,
  },
  {
    title: "9. Watch it",
    body: () =>
      `<p>Both versions are built, then the games start. Watch:</p>
       <ul><li><b>Elo</b>: how much stronger your branch is, ± its margin.</li>
       <li><b>The bar</b> and the <b>LLR</b> graph: the test passes at the right end.</li>
       <li><b>Game pairs</b>: each opening is played twice, once with each color. Bars on the right are pairs your branch won.</li></ul>
       <p>A random mover loses almost every game, so this test passes quickly.</p>`,
    done: (h) => h.lastTestIsOfBranch() && h.lastTestStatus() === "passed",
  },
  {
    title: "10. Keep it",
    target: ".ts-keep",
    body: () =>
      `<p>It passed. Click <b>Keep</b>: you see every changed line, then <b>Keep it</b>. The branch becomes your main version.</p>
       <p>A failed test would mean: delete the branch, or improve it and test again.</p>`,
    done: (h) => !h.onBranch() && h.mainWorkspace()?.search.kind === "negamax",
  },
  {
    title: "Done: tested and kept",
    body: () =>
      `<p>The <b>Timeline</b> in Tests now lists your test, and the chart shows the Elo your main version gained.</p>
       <p>Keep going the same way, one idea per branch:</p>
       <ul><li>Clone, add <b>Alpha-beta pruning</b>, test, keep.</li>
       <li>Then <b>PSQT</b> in the evaluation, <b>MVV-LVA</b> move ordering, a <b>Transposition table</b>… right-click any block and pick <i>Explain this block</i>.</li></ul>
       <p>Small changes need more games: use <b>STC</b> once the big gains are done. The guide page <a href="guide.html#Testing-Changes" target="_blank" rel="noopener">Testing your changes</a> explains every setting.</p>`,
  },
];

// Writing your own blocks --------------------------------------------------------------------

/** The block being written: the editor's text, or the saved block once it is placed. */
function draft(h: TutorialHost, slot: string) {
  const text = h.editorSource() ?? h.placedCustom(slot)?.source ?? "";
  const parsed = parseBlock(text);
  return { block: parsed.block?.slot === slot ? parsed.block : null, errors: parsed.diagnostics.filter((d) => d.level === "error") };
}

/** The code of a block's sections at `hook`. */
function hookCode(h: TutorialHost, slot: string, hook: string): string {
  return (draft(h, slot).block?.sections ?? [])
    .filter((x) => x.kind === "hook" && x.hook === hook)
    .map((x) => x.body)
    .join("\n");
}

const NEW_BLOCK = (name: string, slot: string) =>
  `<p>Close the panel (<b>Esc</b>). In the drawer on the left, open <b>My blocks</b>, then <b>New or import</b>, and click <b>New block…</b>.</p>
   <ul><li><b>Name</b>: <code>${name}</code></li><li><b>Goes in</b>: <i>${slot}</i></li><li>Switch <b>off</b> <i>Start with example code</i>: you write it all yourself.</li></ul>
   <p>Then click <b>Create and edit</b>. The block editor opens with only the header.</p>`;

const TEST_STEPS = (what: string, preset: "VSTC" | "STC"): Step[] => [
  {
    title: `Test it`,
    target: "#tests-btn",
    body: () =>
      isDesktop
        ? `<p>Click <b>Tests</b> at the top. The test plays your branch against <i>main</i>, the engine without your block.</p>
           <p>Pick <b>${preset}</b> and click <b>▶ Start test</b>. ${preset === "STC" ? "A change like this one gains less than a whole new search, so it needs longer games and more of them: this can take a while. Watch the Elo and the LLR graph." : "Centre control should help an engine that only counts material a lot, so short games are enough."}</p>`
        : `<p>In the desktop app you would now test your branch against <i>main</i> with <b>${preset}</b>. On the website, click <b>Skip</b>.</p>`,
    done: (h) => h.lastTestIsOfBranch() && h.lastTestStatus() !== null,
  },
  {
    title: "The result",
    body: () =>
      `<p>When the test ends you see if ${what} made your engine stronger.</p>
       <ul><li><b>Passed</b>: it is stronger. Good work: the code is all yours.</li>
       <li><b>Failed</b>: not stronger, with these numbers. That happens to every engine developer: change a number on the block (they are parameters), and test again.</li></ul>`,
    done: (h) => h.lastTestIsOfBranch() && !!h.lastTestStatus() && h.lastTestStatus() !== "running",
  },
  {
    title: "Keep it, or not",
    target: ".ts-keep, .ts-delete",
    body: () =>
      `<p>Passed: click <b>Keep</b> and <b>Keep it</b>, and your block is part of your main engine. Failed: click <b>Delete</b> to throw the branch away (your block stays in <b>My blocks</b>).</p>`,
    done: (h) => !h.onBranch(),
  },
];

/** Number the steps: "3. Title". */
const numbered = (steps: Step[]): Step[] => steps.map((st, i) => (i === 0 || i === steps.length - 1 ? st : { ...st, title: `${i}. ${st.title}` }));

/** The third tutorial: your own evaluation term, every line typed yourself. */
const EVAL_STEPS: Step[] = numbered([
  {
    title: "Write your own evaluation term",
    body: () =>
      `<p>So far you used blocks someone else wrote. Now you write one yourself, every line: an <b>evaluation term</b> that gives a bonus for pieces in the centre of the board.</p>
       <p>You don't need to know Rust: each step shows what to type, and why. It takes about 15 minutes.</p>
       <p>You start from a small engine that searches well (alpha-beta, quiescence search) but only counts material: it has no idea where its pieces should stand. Save your current work first if you want to keep it.</p>`,
    action: { label: "Start from the tutorial engine", run: (h) => void h.startFrom("eval") },
    done: (h) => !h.onBranch() && h.workspace()?.search.kind === "negamax" && h.workspace()?.eval.kind === "hce" && searchBlocks(h.workspace()).includes("alpha_beta"),
  },
  {
    title: "A branch for your idea",
    target: "#branch-btn",
    body: () => `<p>Click <b>⑂ main</b>, type <code>+ centre control</code> and click <b>Clone "main"</b>. Your idea gets its own copy of the engine, so you can test it against the engine without it.</p>`,
    done: (h) => h.onBranch(),
  },
  {
    title: "A new, empty block",
    target: "#cat_my_blocks",
    body: () => NEW_BLOCK("Centre control", "Evaluation term"),
    done: (h) => !!draft(h, "eval").block,
  },
  {
    title: "The header",
    body: () =>
      `<p>The lines between the two <code>//! ---</code> lines are the block's <b>header</b>:</p>
       <ul><li><code>id</code>: its name in the code (small letters and <code>_</code>);</li><li><code>label</code>: its name on the canvas;</li><li><code>slot</code>: where it goes, here <code>eval</code>: the evaluation.</li></ul>
       <p>Click after <code>description:</code> and type one line about your block, for example:</p>
       ${code("Pieces in the centre control more squares.")}
       <p>It shows when you hover over the block.</p>`,
    done: (h) => !!draft(h, "eval").block?.description.trim(),
  },
  {
    title: "A number you can tune",
    body: () =>
      `<p>How much is a piece in the centre worth? You don't know yet, so make it a <b>parameter</b>: a number on the block you can change without touching the code.</p>
       <p>Add these two lines to the header, just <b>above</b> the last <code>//! ---</code> line:</p>
       ${code(`//! params:
//!   CENTRE_BONUS: S = S(20, 0) "Bonus"`)}
       <ul><li><code>CENTRE_BONUS</code>: the name you use in your code;</li>
       <li><code>S</code>: a score with two values, for the middlegame and the endgame. <code>S(20, 0)</code>: 20 centipawns (a fifth of a pawn) in the middlegame, nothing in the endgame, when the centre matters less;</li>
       <li><code>"Bonus"</code>: the field's name on the block.</li></ul>`,
    done: (h) => !!draft(h, "eval").block?.params.some((p) => p.type === "S"),
  },
  {
    title: "Where the code goes",
    body: () =>
      `<p>Below the header, on a new line, type the <b>hook</b> and a comment that says what your code does:</p>
       ${code(`// @hook eval
// Pieces in the centre control more squares: give them a bonus.`)}
       <p><code>// @hook eval</code> puts your code in <code>evaluate</code>, the function that scores a position: every evaluation term adds its score there. The comment is shown in the code tour.</p>
       <p>There your code can use:</p>
       <ul><li><code>board</code>: the position (where every piece stands, whose move it is);</li>
       <li><code>score</code>: the total so far, from White's point of view. Your term adds to it;</li>
       <li>names from the chess library: <code>Square</code> (<code>Square::E4</code>), <code>Color</code> (<code>Color::White</code>) and <code>Piece</code> (<code>Piece::Knight</code>).</li></ul>
       <p>In the editor, <b>Ctrl+Space</b> lists everything you can use where the cursor is.</p>`,
    done: (h) => !!draft(h, "eval").block?.sections.some((x) => x.kind === "hook" && x.hook === "eval"),
  },
  {
    title: "The code",
    body: () =>
      `<p>Under the comment, type these lines:</p>
       ${code(`let centre = Square::D4.bitboard() | Square::E4.bitboard()
    | Square::D5.bitboard() | Square::E5.bitboard();
let white = (board.colors(Color::White) & centre).len() as i32;
let black = (board.colors(Color::Black) & centre).len() as i32;
score += CENTRE_BONUS * (white - black);`)}
       <ul><li><b>The first two lines</b>: the four centre squares as one <i>bitboard</i>, a set of squares. <code>|</code> puts squares together.</li>
       <li><b>White and black</b>: <code>board.colors(Color::White)</code> are all White's pieces; <code>&amp; centre</code> keeps those on a centre square; <code>.len()</code> counts them; <code>as i32</code> makes the count a number to calculate with.</li>
       <li><b>The last line</b>: scores are from White's point of view, so White's centre pieces add the bonus and Black's take it away.</li></ul>
       <p>The <b>Checks</b> on the right of the editor must show no errors. Typed it differently? Fine, as long as it adds to <code>score</code>.</p>`,
    done: (h) => {
      const d = draft(h, "eval");
      const body = hookCode(h, "eval", "eval");
      return !d.errors.length && /score\s*\+=/.test(body) && !!d.block?.params.some((p) => body.includes(p.rust));
    },
  },
  {
    title: "Save it",
    target: ".be-foot .btn.primary",
    body: () => `<p>Click <b>Save block</b> (or press Ctrl+S). Your block is placed in the evaluation of your engine, and saved in <b>My blocks</b>.</p>`,
    done: (h) => !!h.placedCustom("eval") && h.editorSource() === null,
  },
  {
    title: "Your code in the engine",
    enter: (h) => {
      const b = h.placedCustom("eval");
      if (b) h.showLines("src/eval.rs", `// @block ${b.id}`, 8);
    },
    body: () =>
      `<p>Your lines are now part of <code>evaluate</code> in <code>src/eval.rs</code>, between the <code>// @block</code> and <code>// @end</code> markers of your block. <code>CENTRE_BONUS</code> is in <code>src/params.rs</code>.</p>
       <p>On the canvas your block sits in the evaluation, with a <b>Bonus</b> field: that is your parameter.</p>`,
  },
  {
    title: "Does it compile?",
    target: "#run-btn",
    body: () =>
      isDesktop
        ? `<p>Click <b>▶ Run</b>. If cargo finds a mistake, the panel shows it with its line in <code>src/eval.rs</code>: right-click your block, pick <i>Edit this block</i>, fix it and Run again.</p><p>When the engine answers <code>uciok</code>, your code compiled.</p>`
        : `<p>In the desktop app, <b>▶ Run</b> builds the engine and shows any mistake cargo finds. On the website, export the project and run <code>cargo build --release</code>, or click <b>Skip</b>.</p>`,
    action: isDesktop ? { label: "Run it for me", run: (h) => h.runEngine() } : undefined,
    done: (h) => h.engineRunning(),
  },
  ...TEST_STEPS("centre control", "VSTC"),
  {
    title: "Done: your own evaluation term",
    body: () =>
      `<p>You wrote a whole block: a header, a parameter, a hook and the code. That is all a block is.</p>
       <p>Ideas for your next term, written the same way:</p>
       <ul><li>a bonus for knights near the centre: <code>board.pieces(Piece::Knight)</code> instead of all pieces, and a bigger set of squares;</li>
       <li>a penalty for <b>doubled pawns</b>, two pawns of one colour on the same file;</li>
       <li>a bonus for a rook on the 7th rank.</li></ul>
       <p>The guide page <a href="guide.html#Making-A-New-Block" target="_blank" rel="noopener">Making a new block</a> lists every hook and what you can use there. Next: the tutorial <b>your own search block</b> (in the <b>☰</b> menu).</p>`,
  },
]);

/** The fourth tutorial: your own search block, null move pruning, every line typed yourself. */
const SEARCH_STEPS: Step[] = numbered([
  {
    title: "Write your own search block",
    body: () =>
      `<p>Now a block for the <b>search</b>: <b>null move pruning</b>, one of the strongest ideas in chess engines.</p>
       <p>The idea: in some positions you are so far ahead that even if you <i>pass</i> (let the opponent move twice), a quick, shallow search still says you are winning. Then the opponent will never let you get here, and this position needs no further search. That cuts away a large part of the tree.</p>
       <p>You type every line yourself, and you see the effect in the <b>Tree</b> view. You start from an engine with alpha-beta, a transposition table and good move ordering, but no pruning yet. Save your current work first if you want to keep it.</p>`,
    action: { label: "Start from the tutorial engine", run: (h) => void h.startFrom("search") },
    done: (h) => !h.onBranch() && searchBlocks(h.workspace()).includes("principal_variation_search") && searchBlocks(h.workspace()).includes("history"),
  },
  {
    title: "Look at the search first",
    target: "#tree-btn",
    body: () =>
      isDesktop
        ? `<p>Click <b>Tree</b> at the top. Keep <i>main</i>, the start position and depth <b>5</b>, and click <b>● Record tree</b>.</p><p>Note how many <b>nodes</b> it has. Open a few rows: every move of every position the engine looked at.</p>`
        : `<p>Click <b>Tree</b> at the top and open the <b>Sample tree</b>. Recording your own engine's tree needs the desktop app.</p>`,
    done: (h) => h.treeOpen() && h.treeReasons().length > 0,
  },
  {
    title: "A branch for your idea",
    target: "#branch-btn",
    body: () => `<p>Click <b>Engine</b> to go back, then <b>⑂ main</b>. Type <code>+ null move pruning</code> and click <b>Clone "main"</b>.</p>`,
    done: (h) => h.onBranch(),
  },
  {
    title: "A new, empty block",
    target: "#cat_my_blocks",
    body: () => NEW_BLOCK("My null move pruning", "Search: pruning (before the move loop)"),
    done: (h) => !!draft(h, "pruning").block,
  },
  {
    title: "Two numbers to tune",
    body: () =>
      `<p>Type a description after <code>description:</code>, for example <i>Pass; if we still beat beta, stop here.</i></p>
       <p>Then add the parameters just <b>above</b> the last <code>//! ---</code> line:</p>
       ${code(`//! params:
//!   NULL_MIN_DEPTH: i32 = 3 (1..8) "From depth"
//!   NULL_REDUCTION: i32 = 3 (1..6) "Reduction"`)}
       <ul><li><code>NULL_MIN_DEPTH</code>: only try it when at least 3 plies of search are left; closer to the leaves it saves little;</li>
       <li><code>NULL_REDUCTION</code>: the search after passing is 3 plies shallower than normal. That makes it cheap;</li>
       <li><code>i32</code> is a whole number; <code>(1..8)</code> is the range allowed on the block.</li></ul>`,
    done: (h) => (draft(h, "pruning").block?.params.length ?? 0) >= 2,
  },
  {
    title: "Where the code goes",
    body: () =>
      `<p>Below the header, type the hook and a comment:</p>
       ${code(`// @hook pruning
// Null move pruning: pass, and let the opponent move twice. If a shallow search still beats
// beta, this position is so good that the opponent will avoid it: stop here.`)}
       <p>The <code>pruning</code> hook is in <code>negamax</code> before the move loop: no move of this position was searched yet. When your code <code>return</code>s a score there, the position is done: none of its moves are searched.</p>`,
    done: (h) => !!draft(h, "pruning").block?.sections.some((x) => x.kind === "hook" && x.hook === "pruning"),
  },
  {
    title: "What the search gives you",
    body: () =>
      `<p>Your code runs inside <code>negamax</code>, so it can use what the search knows there:</p>
       <ul><li><code>depth</code>: how many plies of search are left from this position; <code>ply</code>: how far it is from the root;</li>
       <li><code>alpha</code> and <code>beta</code>: the window. <code>beta</code> is the score the opponent will allow at most: reach it, and they avoid this position;</li>
       <li><code>pv_node</code>: <code>true</code> on the main line, where the window is open (<code>beta - alpha &gt; 1</code>) and the exact score matters. Don't prune there;</li>
       <li><code>in_check</code>: <code>true</code> when the side to move is in check (passing is not allowed then);</li>
       <li><code>static_eval</code>: the evaluation of the position, without searching;</li>
       <li><code>pos</code>: the position, with <code>pos.make_null()</code> (pass), <code>pos.unmake()</code> (take it back) and <code>pos.last_move_was_null()</code>;</li>
       <li><code>board</code> and <code>stm</code> (the side to move), for <code>has_non_pawn_material(&amp;board, stm)</code>: does that side have a piece besides pawns and king?</li>
       <li><code>self.negamax(pos, depth, ply, alpha, beta)</code>: the search itself. Your block can call it.</li></ul>
       <p>Names like <code>pv_node</code>, <code>static_eval</code> and <code>make_null</code> are only made when a block uses them: the app adds their lines to the engine when your block needs them. <b>Ctrl+Space</b> in the editor lists everything you can use.</p>`,
  },
  {
    title: "The code",
    body: () =>
      `<p>Under the comment, type:</p>
       ${code(`if !pv_node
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
}`)}
       <p><b>When</b> (<code>&amp;&amp;</code> means "and", <code>!</code> means "not"): not on the main line, not in check, enough depth left, the position already looks good enough (<code>static_eval &gt;= beta</code>), no null move just before (two passes in a row prove nothing), and a piece besides pawns: with only pawns, passing can be the best move (<i>zugzwang</i>), and the trick would lie.</p>
       <p><b>What</b>: pass, search the opponent's reply less deep, and take the pass back. The minus sign turns the opponent's score into ours: that is negamax. The window <code>-beta, -beta + 1</code> is a zero window: it only asks "do we stay at beta or above?", which is cheap. If yes, <code>return beta</code>: this position is done.</p>`,
    done: (h) => {
      const body = hookCode(h, "pruning", "pruning");
      return !draft(h, "pruning").errors.length && /make_null/.test(body) && /unmake/.test(body) && /\breturn\b/.test(body);
    },
  },
  {
    title: "Save it",
    target: ".be-foot .btn.primary",
    body: () => `<p>Click <b>Save block</b> (or press Ctrl+S). Your block goes into your Negamax search, before the move loop.</p>`,
    done: (h) => !!h.placedCustom("pruning") && h.editorSource() === null,
  },
  {
    title: "Your code in the search",
    enter: (h) => {
      const b = h.placedCustom("pruning");
      if (b) h.showLines("src/search.rs", `// @block ${b.id}`, 18);
    },
    body: () =>
      `<p>Here it is in <code>src/search.rs</code>, in <code>negamax</code>, after the transposition table was checked and before the moves are generated.</p>
       <p>Scroll up a little to see the lines the app added because your block uses them: <code>let pv_node = beta - alpha &gt; 1;</code>, <code>let stm = …</code> and <code>let static_eval = …</code>. <code>make_null</code> was added to <code>src/position.rs</code>.</p>`,
  },
  {
    title: "See what it cuts",
    target: "#tree-btn",
    body: () =>
      isDesktop
        ? `<p>Open <b>Tree</b> again, pick your branch <i>+ null move pruning</i>, and record the same position at depth 5.</p>
           <ul><li>rows marked <b>null move</b> are your block passing;</li>
           <li>rows tagged with your block's name are positions it cut: none of their moves were searched;</li>
           <li><b>Compare</b> shows how many nodes it saved against the tree of <i>main</i>.</li></ul>
           <p>If cargo found a mistake, the build output shows it: fix your block (right-click > <i>Edit this block</i>) and record again.</p>`
        : `<p>In the desktop app you would record your branch's tree now and see the positions your block cuts. On the website, click <b>Skip</b>.</p>`,
    done: (h) => {
      const b = h.placedCustom("pruning");
      return !!b && h.treeReasons().includes(b.id);
    },
  },
  ...TEST_STEPS("null move pruning", "VSTC"),
  {
    title: "Done: your own search block",
    body: () =>
      `<p>You wrote a pruning block, saw it work in the search tree, and tested it.</p>
       <p>Ideas to try next, one branch each, always with a test:</p>
       <ul><li>reduce more at higher depths: <code>depth - 1 - NULL_REDUCTION - depth / 4</code>;</li>
       <li><b>reverse futility pruning</b> in the same slot: near the leaves, when <code>static_eval</code> minus a margin per ply is still above <code>beta</code>, <code>return static_eval</code>;</li>
       <li>compare with the built-in <b>Null move pruning</b> block: right-click it in the drawer to read its code.</li></ul>
       <p>Not every idea gains: a test tells. The guide page <a href="guide.html#The-Search-Tree" target="_blank" rel="noopener">The search tree</a> explains everything the Tree view shows.</p>`,
  },
]);

export type CourseId = "first" | "branches" | "eval" | "search";

const COURSES: Record<CourseId, { steps: Step[]; key: string; label: string }> = {
  first: { steps: STEPS, key: "cfs.tutorial.step", label: "Tutorial" },
  branches: { steps: BRANCH_STEPS, key: "cfs.tutorial2.step", label: "Branches tutorial" },
  eval: { steps: EVAL_STEPS, key: "cfs.tutorial3.step", label: "Your own evaluation term" },
  search: { steps: SEARCH_STEPS, key: "cfs.tutorial4.search.step", label: "Your own search block" },
};

const SEEN = "cfs.tutorial.seen";

const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string | null): void {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      // Storage can be unavailable; the tutorial then starts over after a reload.
    }
  },
};

export class Tutorial {
  private index = -1;
  private course: CourseId = "first";
  private card: HTMLElement | null = null;
  private pointed: Element | null = null;
  private timer: number | undefined;

  constructor(private readonly host: TutorialHost) {}

  private get steps(): Step[] {
    return COURSES[this.course].steps;
  }

  get courseId(): CourseId | null {
    return this.index >= 0 ? this.course : null;
  }

  get running(): boolean {
    return this.index >= 0;
  }

  /** Continues a tutorial left open before a reload, or offers it once to new visitors. */
  resumeOrOffer(): void {
    for (const [id, c] of Object.entries(COURSES) as [CourseId, (typeof COURSES)[CourseId]][]) {
      const saved = Number(store.get(c.key));
      if (store.get(c.key) !== null && saved >= 0 && saved < c.steps.length) {
        this.course = id;
        return this.go(saved);
      }
    }
    if (store.get(SEEN)) return;
    store.set(SEEN, "1");
    this.offer();
  }

  start(course: CourseId = "first"): void {
    store.set(SEEN, "1");
    if (this.index >= 0 && this.course !== course) store.set(COURSES[this.course].key, null);
    this.course = course;
    this.go(0);
  }

  stop(): void {
    this.index = -1;
    window.clearInterval(this.timer);
    this.timer = undefined;
    store.set(COURSES[this.course].key, null);
    this.point(null);
    this.host.clearLines();
    this.card?.remove();
    this.card = null;
  }

  /** Call when the workspace, the open file, the folder or an export changed. */
  update(): void {
    if (this.index >= 0) this.render(false);
  }

  private offer(): void {
    const card = this.frame();
    card.classList.add("tut-offer");
    card.innerHTML = `<div class="tut-head"><span>New here?</span></div>
      <strong class="tut-title">Build your first chess engine</strong>
      <p>A 10-minute tutorial: from an empty canvas to an engine you build and play against.</p>
      <div class="tut-foot"><span class="tut-spacer"></span><button type="button" class="btn" data-act="later">Not now</button><button type="button" class="btn primary" data-act="start">Start the tutorial</button></div>`;
    card.querySelector('[data-act="later"]')!.addEventListener("click", () => this.stop());
    card.querySelector('[data-act="start"]')!.addEventListener("click", () => this.start());
  }

  private frame(): HTMLElement {
    this.card?.remove();
    const card = document.createElement("section");
    card.className = "tut";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Tutorial");
    // Copy buttons: one listener for the card, so redrawn steps keep working.
    card.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".tut-copy");
      if (!b) return;
      const text = b.nextElementSibling?.textContent ?? "";
      void copyText(text).then((ok) => {
        b.textContent = ok ? "Copied" : "Select and copy";
        window.setTimeout(() => b.isConnected && (b.textContent = "Copy"), 1500);
      });
    });
    document.body.append(card);
    this.card = card;
    return card;
  }

  private go(index: number): void {
    this.index = index;
    store.set(COURSES[this.course].key, String(index));
    this.host.clearLines();
    this.steps[index]!.enter?.(this.host);
    this.render(true);
    // Steps that wait on panels and tests check again now and then.
    this.timer ??= window.setInterval(() => this.update(), 600);
  }

  private render(fresh: boolean): void {
    const step = this.steps[this.index]!;
    const done = step.done ? step.done(this.host) : true;
    if (!fresh && this.card?.dataset.step === String(this.index) && this.card.dataset.done === String(done)) {
      // Only the dynamic text (names) may have changed, or the element pointed at was redrawn.
      const body = this.card.querySelector<HTMLElement>(".tut-body");
      const html = step.body(this.host);
      // Compare with the text it was made from: the browser writes innerHTML back differently.
      if (body && body.dataset.html !== html) {
        body.innerHTML = html;
        body.dataset.html = html;
      }
      if (!done && step.target && !this.pointed?.isConnected) this.point(step.target);
      return;
    }
    const card = this.card && !this.card.classList.contains("tut-offer") ? this.card : this.frame();
    card.dataset.step = String(this.index);
    card.dataset.done = String(done);
    const last = this.index === this.steps.length - 1;
    card.innerHTML = `<div class="tut-head"><span>${COURSES[this.course].label} · ${this.index + 1} of ${this.steps.length}</span><button type="button" class="tut-x" title="Close the tutorial" aria-label="Close the tutorial">×</button></div>
      <strong class="tut-title">${step.title}</strong>
      <div class="tut-body">${step.body(this.host)}</div>
      ${step.done ? `<p class="tut-state ${done ? "ok" : ""}">${done ? "✓ Done" : "Waiting for you…"}</p>` : ""}
      <div class="tut-foot">
        ${this.index > 0 ? '<button type="button" class="btn" data-act="back">Back</button>' : ""}
        <span class="tut-spacer"></span>
        ${step.action && !done ? `<button type="button" class="btn" data-act="action">${step.action.label}</button>` : ""}
        ${step.done && !done ? '<button type="button" class="btn link" data-act="skip">Skip</button>' : ""}
        <button type="button" class="btn primary" data-act="next" ${done ? "" : "disabled"}>${last ? "Finish" : "Next"}</button>
      </div>`;
    card.querySelector(".tut-x")!.addEventListener("click", () => this.stop());
    card.querySelector('[data-act="back"]')?.addEventListener("click", () => this.go(this.index - 1));
    card.querySelector('[data-act="skip"]')?.addEventListener("click", () => this.next());
    card.querySelector('[data-act="next"]')!.addEventListener("click", () => this.next());
    card.querySelector('[data-act="action"]')?.addEventListener("click", () => {
      step.action!.run(this.host);
      this.render(false);
      window.setTimeout(() => this.render(false), 300);
    });
    const body = card.querySelector<HTMLElement>(".tut-body");
    if (body) body.dataset.html = step.body(this.host);
    this.point(done ? null : (step.target ?? null));
  }

  private next(): void {
    if (this.index >= this.steps.length - 1) return this.stop();
    this.go(this.index + 1);
  }

  /** Makes the element the step talks about pulse. */
  private point(selector: string | null): void {
    this.pointed?.classList.remove("tut-target");
    this.pointed = selector ? document.querySelector(selector) : null;
    this.pointed?.classList.add("tut-target");
  }
}

/** Number of steps, for tests. */
export const TUTORIAL_STEPS = STEPS.length;
