// The Tree view: record how a branch of your engine searches one position,
// and walk through the tree it built: every node, its window and score, and
// what ended it (a beta cutoff, or a block such as null move pruning). The
// desktop app records trees; the website opens saved trees and a sample.

import { Chessground } from "chessground";
import type { Api } from "chessground/api";
import type { Key } from "chessground/types";
import "chessground/assets/chessground.base.css";
import "chessground/assets/chessground.brown.css";
import "chessground/assets/chessground.cburnett.css";
import { branchList, generateProject, type Workbench } from "@cfs/codegen";
import { projectName } from "./build";
import { Chess, DEFAULT_POSITION, fenProblem } from "./chessutil";
import { DESKTOP_DOWNLOAD_URL, desktop } from "./platform";
import {
  TreePositions,
  depthChange,
  isResearch,
  parseTree,
  reasonTag,
  reasonText,
  scoreText,
  summarize,
  treeToJson,
  type SearchTree,
  type TreeNode,
} from "./tree";
import { UciEngine } from "./uci";

export interface TreeHost {
  workbench(): Workbench;
  sync(): void;
  toast(message: string): void;
  shown(visible: boolean): void;
  /** A block's name on the canvas, by its id (built-in or your own). */
  labelOf(id: string): string | null;
  /** Saves a file (a download on the website). */
  download(name: string, text: string): void;
}

interface Settings {
  branch: string;
  fen: string;
  depth: number;
  nodes: number;
}

const SETTINGS_KEY = "cfs.tree.settings";
const NODE_LIMITS = [10_000, 50_000, 200_000];
/** Rows drawn under one node before a "show more" row. */
const PAGE = 150;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(text: string, title: string, cls = "btn"): HTMLButtonElement {
  const b = el("button", cls, text);
  b.type = "button";
  b.title = title;
  return b;
}

function loadSettings(): Settings {
  const base: Settings = { branch: "", fen: "", depth: 4, nodes: 50_000 };
  try {
    return { ...base, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<Settings>) };
  } catch {
    return base;
  }
}

function storeSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* a convenience */
  }
}

/** The kind of tag a reason gets: colours for cutoffs, pruning by blocks, leaves. */
function tagClass(reason: string): string {
  if (reason === "cutoff") return "tv-tag cut";
  if (reason === "all") return "tv-tag all";
  if (["eval", "stand_pat", "quiescence", "mate", "no_moves", "stopped", "search", "negamax"].includes(reason)) return "tv-tag leaf";
  return "tv-tag block";
}

export class TreeView {
  private readonly page: HTMLElement;
  private settings = loadSettings();
  private tree: SearchTree | null = null;
  private positions: TreePositions | null = null;
  /** Trees recorded or opened this session, newest first (for comparing). */
  private history: SearchTree[] = [];
  private compareWith = -1;
  private expanded = new Set<number>();
  /** How many children are shown, for nodes with very many. */
  private shownChildren = new Map<number, number>();
  private selected = -1;
  private board: Api | null = null;
  private busy = false;
  private status = "";
  private engine: UciEngine | null = null;
  private log: string[] = [];

  constructor(
    private readonly root: HTMLElement,
    private readonly host: TreeHost,
  ) {
    root.classList.add("tree-view");
    root.hidden = true;
    this.page = el("div", "tv-page");
    root.append(this.page);
    root.addEventListener("keydown", (e) => this.onKey(e));
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** The tree on screen (for tests and tutorials). */
  get current(): SearchTree | null {
    return this.tree;
  }

  open(): void {
    this.host.sync();
    this.settings = loadSettings();
    if (this.root.hidden) {
      this.root.hidden = false;
      this.host.shown(true);
    }
    this.render();
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.host.shown(false);
  }

  refresh(): void {
    if (this.isOpen) this.render();
  }

  /** Opens the view set up for a position (and branch), e.g. from Play. */
  show(opts: { fen?: string; branch?: string }): void {
    if (opts.fen !== undefined) this.settings.fen = opts.fen === DEFAULT_POSITION ? "" : opts.fen;
    if (opts.branch) this.settings.branch = opts.branch;
    storeSettings(this.settings);
    this.open();
  }

  /** Shows a tree (recorded, opened from a file or the sample). */
  setTree(t: SearchTree): void {
    this.tree = t;
    this.positions = new TreePositions(t);
    this.history = [t, ...this.history.filter((h) => h !== t)].slice(0, 8);
    this.compareWith = this.history.length > 1 ? 1 : -1;
    this.expanded = new Set(t.roots);
    this.shownChildren.clear();
    this.selected = t.roots.at(-1) ?? -1;
    this.render();
  }

  // Recording ----------------------------------------------------------------------------------

  async record(): Promise<void> {
    if (!desktop || this.busy) return;
    const d = desktop;
    this.host.sync();
    const wb = this.host.workbench();
    const s = this.settings;
    const branch = wb.branches[s.branch] ?? wb.branches[wb.current]!;
    const fen = s.fen.trim() || DEFAULT_POSITION;
    this.busy = true;
    this.log = [];
    this.setStatus(`Building "${branch.name}" with the recorder…`);
    this.render();
    try {
      let files;
      try {
        files = generateProject(structuredClone(branch.workspace), { trace: true });
      } catch (err) {
        throw new Error(`"${branch.name}" can't be recorded: ${err instanceof Error ? err.message : String(err)}`);
      }
      const dir = await d.defaultProjectDir(`${projectName(wb, branch.id, branch.workspace)}-tree`);
      await d.writeProject(
        dir,
        files.map((f) => ({ path: f.path, contents: f.contents })),
      );
      const program = await d.buildEngine(dir, (l) => this.log.push(l));
      await this.engine?.quit();
      const e = new UciEngine(d, "tree", (l) => {
        if (!l.startsWith("tree ")) this.log.push(l);
      });
      this.engine = e;
      await e.start(program, dir, branch.workspace.engine.transpositionTable ? { Hash: 16 } : {});
      this.setStatus(`Searching to depth ${s.depth}…`);
      const pos = fen === DEFAULT_POSITION ? "position startpos" : `position fen ${fen}`;
      await e.send(pos);
      const line = await e.ask(`tree depth ${s.depth} nodes ${s.nodes}`, (l) => l.startsWith("tree "));
      await e.quit();
      this.engine = null;
      const t = parseTree(line.slice(5), `${branch.name} · depth ${s.depth}`);
      this.busy = false;
      this.setStatus("");
      this.setTree(t);
    } catch (err) {
      this.busy = false;
      this.setStatus(err instanceof Error ? err.message : String(err));
      this.render();
    }
  }

  private async stopRecording(): Promise<void> {
    await this.engine?.quit();
    this.engine = null;
    this.busy = false;
    this.setStatus("Stopped.");
    this.render();
  }

  private setStatus(text: string): void {
    this.status = text;
    const st = this.page.querySelector(".tv-status");
    if (st) st.textContent = text;
  }

  private async openSample(): Promise<void> {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}sample-tree.json`);
      if (!res.ok) throw new Error(String(res.status));
      this.setTree(parseTree(await res.text(), "Sample: the engine with every block · depth 6"));
    } catch {
      this.host.toast("Could not load the sample tree.");
    }
  }

  private openFile(): void {
    const input = el("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => {
      const f = input.files?.[0];
      if (!f) return;
      void f.text().then(
        (text) => {
          try {
            this.setTree(parseTree(text, f.name.replace(/\.json$/, "")));
          } catch (err) {
            this.host.toast(err instanceof Error ? err.message : "This is not a search tree file.");
          }
        },
        () => this.host.toast("Could not read that file."),
      );
    });
    input.click();
  }

  // Drawing -------------------------------------------------------------------------------------

  private render(): void {
    const scroll = this.page.querySelector<HTMLElement>(".tv-tree")?.scrollTop ?? 0;
    this.page.replaceChildren(this.renderControls());
    const body = el("div", "tv-body");
    if (this.tree) {
      body.append(this.renderSummary(this.tree), this.renderTree(this.tree), this.renderNode(this.tree));
    } else {
      const empty = el("section", "ts-card tv-empty");
      empty.innerHTML = `<h3>How does your engine search?</h3>
        <p>A search tree shows every position your engine looked at to choose one move: which moves it tried, how deep, and why it stopped looking. You see alpha-beta cut off moves it doesn't need, and each pruning block skip work.</p>
        <p>${desktop ? "Pick a branch and a position above and click <b>● Record tree</b>. Start small: depth 3 or 4." : "Open the sample tree to look around. Recording your own engine's tree needs the desktop app."}</p>`;
      body.append(empty);
    }
    this.page.append(body);
    const tree = this.page.querySelector<HTMLElement>(".tv-tree");
    if (tree) tree.scrollTop = scroll;
    this.drawBoard();
  }

  private renderControls(): HTMLElement {
    const card = el("section", "ts-card tv-controls");
    const head = el("div", "tv-head");
    head.append(el("h3", undefined, "Search tree"));
    head.append(el("span", "br-meta", "What your engine looked at to choose one move"));
    card.append(head);
    const row = el("div", "tv-row-controls");
    const field = (label: string, input: HTMLElement, cls = "") => {
      const l = el("label", `ts-field ${cls}`);
      l.append(el("span", undefined, label), input);
      return l;
    };
    if (desktop) {
      const wb = this.host.workbench();
      const branches = branchList(wb);
      const s = this.settings;
      if (!branches.some((b) => b.id === s.branch)) s.branch = wb.current;
      const sel = el("select", "tv-branch");
      for (const b of branches) {
        const o = el("option", undefined, b.name);
        o.value = b.id;
        o.selected = b.id === s.branch;
        sel.append(o);
      }
      sel.addEventListener("change", () => {
        s.branch = sel.value;
        storeSettings(s);
      });
      const fen = el("input", "tv-fen");
      fen.placeholder = "Start position, or paste a FEN";
      fen.spellcheck = false;
      fen.value = s.fen;
      fen.addEventListener("change", () => {
        s.fen = fen.value.trim();
        storeSettings(s);
        this.render();
      });
      const depth = el("input", "tv-depth");
      depth.type = "number";
      depth.min = "1";
      depth.max = "20";
      depth.value = String(s.depth);
      depth.addEventListener("change", () => {
        s.depth = Math.max(1, Math.min(20, Math.round(Number(depth.value) || 4)));
        storeSettings(s);
      });
      const limit = el("select", "tv-limit");
      for (const n of NODE_LIMITS) {
        const o = el("option", undefined, n.toLocaleString());
        o.value = String(n);
        o.selected = n === s.nodes;
        limit.append(o);
      }
      limit.addEventListener("change", () => {
        s.nodes = Number(limit.value);
        storeSettings(s);
      });
      row.append(field("Branch", sel), field("Position", fen, "tv-fenfield"), field("Depth", depth), field("Keep at most (nodes)", limit));
      const problem = s.fen ? fenProblem(s.fen) : null;
      const go = button(this.busy ? "Recording…" : "● Record tree", "Build this branch with a recorder and search the position", "btn primary tv-record");
      go.disabled = this.busy || !!problem;
      go.addEventListener("click", () => void this.record());
      row.append(go);
      if (this.busy) {
        const stop = button("■ Stop", "Stop recording", "btn tv-stop");
        stop.addEventListener("click", () => void this.stopRecording());
        row.append(stop);
      }
      if (problem) card.append(el("p", "ts-problem", `Position: ${problem}`));
    } else {
      const box = el("div", "dock-notice ts-notice tv-web");
      box.innerHTML = `<p><b>Recording your own engine's tree needs the desktop app</b>: it builds the branch with a recorder and searches the position. Here you can open the sample tree, or a tree file saved in the app.</p>`;
      const a = el("a", "btn", "Get the desktop app");
      a.href = DESKTOP_DOWNLOAD_URL;
      a.target = "_blank";
      a.rel = "noopener";
      box.append(a);
      card.append(box);
    }
    const sample = button("Sample tree", "A tree recorded from an engine with every block, depth 6", "btn tv-sample");
    sample.addEventListener("click", () => void this.openSample());
    const open = button("Open tree file…", "Open a tree saved with Save tree", "btn tv-open");
    open.addEventListener("click", () => this.openFile());
    row.append(sample, open);
    if (this.tree) {
      const save = button("Save tree", "Save this tree as a file", "btn tv-save");
      save.addEventListener("click", () => this.host.download(`${(this.tree!.label ?? "search-tree").replace(/[^\w.-]+/g, "-")}.json`, treeToJson(this.tree!)));
      row.append(save);
    }
    card.append(row);
    const status = el("p", "tv-status br-meta", this.status);
    card.append(status);
    if (this.log.length && !this.busy && this.status) {
      const log = el("details", "ts-log");
      log.append(el("summary", undefined, "Build output"));
      log.append(el("pre", "ts-out", this.log.slice(-200).join("\n")));
      card.append(log);
    }
    return card;
  }

  private label = (id: string) => this.host.labelOf(id);

  private renderSummary(t: SearchTree): HTMLElement {
    const card = el("section", "ts-card tv-summary");
    const s = summarize(t);
    card.append(el("h3", undefined, t.label ?? "Search tree"));
    const bestSan = t.best ? sanOf(t.fen, t.best) : "";
    const facts = el("dl", "tv-facts");
    const fact = (k: string, v: string) => facts.append(el("dt", undefined, k), el("dd", undefined, v));
    fact("Best move", bestSan || "—");
    fact("Nodes", s.nodes.toLocaleString());
    fact("Search · quiescence", `${s.search.toLocaleString()} · ${s.quiescence.toLocaleString()}`);
    if (s.skipped) fact("Moves skipped", s.skipped.toLocaleString());
    fact("Deepest ply", String(s.maxPly));
    card.append(facts);
    if (t.truncated) card.append(el("p", "br-warn", `The search visited ${t.total.toLocaleString()} nodes; the first ${s.nodes.toLocaleString()} are kept. Lower the depth, or keep more nodes.`));

    card.append(el("h4", undefined, "What ended the nodes"));
    card.append(this.bars(s.endings.map((e) => ({ name: reasonTag(e.reason, this.label), value: e.nodes, cls: tagClass(e.reason), title: reasonText(e.reason, null, this.label) }))));
    if (s.stops.length) {
      card.append(el("h4", undefined, "Moves not searched, by"));
      card.append(this.bars(s.stops.map((e) => ({ name: reasonTag(e.reason, this.label), value: e.nodes, cls: tagClass(e.reason), title: `Nodes where ${reasonTag(e.reason, this.label)} skipped moves` }))));
    }
    card.append(el("h4", undefined, "Nodes per ply"));
    card.append(this.bars(s.perPly.map((v, ply) => ({ name: `ply ${ply}`, value: v, cls: "tv-tag ply", title: `${v} nodes ${ply} moves from the root` }))));

    if (this.history.length > 1) {
      card.append(el("h4", undefined, "Compare"));
      const sel = el("select", "tv-compare");
      this.history.forEach((h, i) => {
        if (i === 0) return;
        const o = el("option", undefined, h.label ?? `Tree ${i}`);
        o.value = String(i);
        o.selected = i === this.compareWith;
        sel.append(o);
      });
      sel.addEventListener("change", () => {
        this.compareWith = Number(sel.value);
        this.render();
      });
      card.append(sel);
      const other = this.history[this.compareWith];
      if (other) card.append(this.compareTable(t, other));
    }
    return card;
  }

  private bars(rows: { name: string; value: number; cls: string; title: string }[]): HTMLElement {
    const box = el("div", "tv-bars");
    const max = Math.max(1, ...rows.map((r) => r.value));
    for (const r of rows) {
      const row = el("div", "tv-bar");
      row.title = r.title;
      const name = el("span", `${r.cls} tv-barname`, r.name);
      const track = el("span", "tv-bartrack");
      const fill = el("span", "tv-barfill");
      fill.style.width = `${((r.value / max) * 100).toFixed(1)}%`;
      track.append(fill);
      row.append(name, track, el("span", "tv-barval", r.value.toLocaleString()));
      box.append(row);
    }
    return box;
  }

  private compareTable(a: SearchTree, b: SearchTree): HTMLElement {
    const sa = summarize(a);
    const sb = summarize(b);
    const table = el("table", "tv-cmp");
    const head = el("tr");
    head.append(el("th"), el("th", undefined, a.label ?? "This tree"), el("th", undefined, b.label ?? "Other"));
    table.append(head);
    const row = (name: string, x: number, y: number) => {
      const tr = el("tr");
      tr.append(el("td", undefined, name), el("td", undefined, x.toLocaleString()), el("td", undefined, y.toLocaleString()));
      table.append(tr);
    };
    row("Nodes", sa.nodes, sb.nodes);
    row("Search nodes", sa.search, sb.search);
    row("Quiescence nodes", sa.quiescence, sb.quiescence);
    const reasons = [...new Set([...sa.endings, ...sb.endings].map((e) => e.reason))];
    for (const r of reasons) {
      row(`Ended by ${reasonTag(r, this.label)}`, sa.endings.find((e) => e.reason === r)?.nodes ?? 0, sb.endings.find((e) => e.reason === r)?.nodes ?? 0);
    }
    if (a.fen !== b.fen) {
      const tr = el("tr");
      const td = el("td", "br-meta", "These trees are of different positions.");
      td.colSpan = 3;
      tr.append(td);
      table.append(tr);
    }
    return table;
  }

  private renderTree(t: SearchTree): HTMLElement {
    const card = el("section", "ts-card tv-treecard");
    const head = el("div", "tv-treehead");
    head.append(el("h3", undefined, "The tree"));
    const expand = button("Open the best line", "Open the nodes along the best line", "btn small tv-bestline");
    expand.addEventListener("click", () => this.openBestLine());
    const collapse = button("Close all", "Close every node", "btn small tv-collapse");
    collapse.addEventListener("click", () => {
      this.expanded = new Set(t.roots);
      this.render();
    });
    head.append(expand, collapse);
    card.append(head);
    card.append(el("p", "br-meta tv-legend", "Each row is a position the search visited, in the order it visited them: the move that leads there, its score for the side that played it, the search depth left and why the search there ended. Click a row to see it on the board; ▸ opens it. Keys: ↑ ↓ to move, → to open, ← to close."));
    const list = el("div", "tv-tree");
    list.tabIndex = 0;
    list.setAttribute("role", "tree");
    const add = (i: number, level: number) => {
      list.append(this.row(t, t.nodes[i]!, level));
      if (!this.expanded.has(i)) return;
      const kids = t.nodes[i]!.children;
      const shown = this.shownChildren.get(i) ?? PAGE;
      kids.slice(0, shown).forEach((k) => add(k, level + 1));
      if (kids.length > shown) {
        const more = button(`Show ${Math.min(PAGE, kids.length - shown)} more of ${kids.length - shown}`, "Show more moves of this node", "tv-more");
        more.style.paddingLeft = `${(level + 1) * 18 + 8}px`;
        more.addEventListener("click", () => {
          this.shownChildren.set(i, shown + PAGE);
          this.render();
        });
        list.append(more);
      }
      // The moves a block didn't search (late move pruning): one row for all of them.
      const n = t.nodes[i]!;
      const searched = kids.filter((k) => t.nodes[k]!.kind !== "skipped").length;
      if (n.stop >= 0 && n.reason !== "cutoff" && n.legal > searched) {
        const rest = el("div", "tv-node skipped tv-rest", `${n.legal - searched} more moves not searched: ${reasonTag(n.reason, this.label)} stopped here`);
        rest.style.paddingLeft = `${(level + 1) * 18 + 26}px`;
        list.append(rest);
      }
    };
    t.roots.forEach((r) => add(r, 0));
    card.append(list);
    return card;
  }

  private row(t: SearchTree, n: TreeNode, level: number): HTMLElement {
    const r = el("div", `tv-node${n.index === this.selected ? " selected" : ""}${n.kind === "skipped" ? " skipped" : ""}`);
    r.dataset.node = String(n.index);
    r.setAttribute("role", "treeitem");
    r.style.paddingLeft = `${level * 18 + 6}px`;
    const toggle = el("span", "tv-toggle", n.children.length ? (this.expanded.has(n.index) ? "▾" : "▸") : "");
    toggle.addEventListener("click", (e) => {
      e.stopPropagation();
      this.toggle(n.index);
    });
    const pos = this.positions!;
    const mover = n.parent < 0 ? "" : pos.san(n.index);
    const move = el("span", "tv-move", n.parent < 0 ? (t.roots.length > 1 ? `Root search ${t.roots.indexOf(n.index) + 1}` : "Root") : mover);
    r.append(toggle, move);
    if (n.kind === "skipped") {
      r.append(el("span", tagClass(n.reason), `skipped · ${reasonTag(n.reason, this.label)}`));
    } else {
      const score = n.parent < 0 ? n.score : -n.score;
      r.append(el("span", "tv-score", scoreText(score)));
      r.append(el("span", "tv-depth", n.kind === "quiescence" ? "q" : `d${n.depth}`));
      const change = depthChange(t, n);
      if (change < 0) r.append(el("span", "tv-badge red", `reduced ${-change}`));
      if (change > 0) r.append(el("span", "tv-badge ext", `extended ${change}`));
      if (n.move === "0000") r.append(el("span", "tv-badge null", "null move"));
      if (isResearch(t, n)) r.append(el("span", "tv-badge re", "re-search"));
      if (n.beta - n.alpha === 1) r.append(el("span", "tv-badge zw", "zero window"));
      // Where the move loop was stopped: a cutoff at move 1, or a block after move 8.
      const at = n.stop >= 0 ? (n.reason === "cutoff" ? ` at move ${n.stop + 1}` : ` after move ${n.stop + 1} of ${n.legal}`) : "";
      const tag = el("span", tagClass(n.reason), `${reasonTag(n.reason, this.label)}${at}`);
      tag.title = reasonText(n.reason, n, this.label);
      r.append(tag);
      if (n.size > 1) r.append(el("span", "tv-size", `${(n.size - 1).toLocaleString()} below`));
    }
    r.title = pos.line(n.index).join(" ");
    r.addEventListener("click", () => this.select(n.index));
    r.addEventListener("dblclick", () => this.toggle(n.index));
    return r;
  }

  private renderNode(t: SearchTree): HTMLElement {
    const card = el("section", "ts-card tv-nodecard");
    const boardEl = el("div", "tv-board");
    card.append(boardEl);
    const n = t.nodes[this.selected];
    const info = el("div", "tv-info");
    if (!n) {
      info.append(el("p", "br-meta", "Click a row to see its position."));
      card.append(info);
      return card;
    }
    const pos = this.positions!;
    const line = pos.line(n.index);
    info.append(el("h4", undefined, line.length ? line.join(" ") : "The root position"));
    const dl = el("dl", "tv-facts");
    const fact = (k: string, v: string) => dl.append(el("dt", undefined, k), el("dd", undefined, v));
    if (n.kind === "skipped") {
      fact("Move", `${pos.san(n.index)}: not searched`);
      fact("Why", reasonText(n.reason, n, this.label));
    } else {
      const side = new Chess(pos.fen(n.index)).turn() === "w" ? "White" : "Black";
      fact("Kind", n.kind === "quiescence" ? "Quiescence search (captures only)" : `Search, depth ${n.depth} left`);
      fact("To move", side);
      fact("Window", n.beta - n.alpha === 1 ? `${scoreText(n.alpha)} / ${scoreText(n.beta)} (zero window: only "better or not?")` : `${scoreText(n.alpha)} to ${scoreText(n.beta)}`);
      fact("Score", `${scoreText(n.score)} for ${side}${n.score <= n.alpha ? " (at most: all moves were worse than alpha)" : n.score >= n.beta ? " (at least: beta cutoff)" : " (exact)"}`);
      fact("Ended by", reasonText(n.reason, n, this.label));
      const searched = n.children.filter((k) => t.nodes[k]!.kind !== "skipped").length;
      if (n.kind === "search") fact("Moves", `${searched} searched of ${n.legal} legal${n.stop >= 0 ? `, stopped after move ${n.stop + 1}` : ""}`);
      fact("Below it", `${(n.size - 1).toLocaleString()} nodes`);
      const change = depthChange(t, n);
      if (change) fact("Depth change", change < 0 ? `Reduced by ${-change}: searched less deep than normal` : `Extended by ${change}: searched deeper than normal`);
    }
    info.append(dl);
    const copy = button("Copy FEN", "Copy this position", "btn small");
    copy.addEventListener("click", () => {
      void navigator.clipboard?.writeText(pos.fen(n.index)).then(
        () => this.host.toast("Copied the FEN."),
        () => this.host.toast("Copy is not available here."),
      );
    });
    const here = button("Record from here", "Record a new tree with this position as the root", "btn small tv-fromhere");
    here.disabled = !desktop;
    here.addEventListener("click", () => {
      this.settings.fen = pos.fen(n.index);
      storeSettings(this.settings);
      this.render();
      void this.record();
    });
    const actions = el("div", "pl-actions");
    actions.append(copy, here);
    info.append(actions);
    card.append(info);
    return card;
  }

  private drawBoard(): void {
    this.board?.destroy();
    const boardEl = this.page.querySelector<HTMLElement>(".tv-board");
    if (!boardEl) {
      this.board = null;
      return;
    }
    const t = this.tree;
    const n = t?.nodes[this.selected];
    const fen = n && this.positions ? this.positions.fen(n.kind === "skipped" ? n.parent : n.index) : (this.settings.fen || DEFAULT_POSITION);
    const mv = n && n.move && n.move !== "0000" ? n.move : null;
    const turn = fen.split(" ")[1] === "b" ? "black" : "white";
    const conf = {
      fen,
      viewOnly: true,
      coordinates: false,
      turnColor: turn as "white" | "black",
      lastMove: mv && n?.kind !== "skipped" ? ([mv.slice(0, 2), mv.slice(2, 4)] as Key[]) : undefined,
      drawable: { autoShapes: mv && n?.kind === "skipped" ? [{ orig: mv.slice(0, 2) as Key, dest: mv.slice(2, 4) as Key, brush: "red" }] : [] },
    };
    this.board = Chessground(boardEl, conf);
  }

  // Interaction ---------------------------------------------------------------------------------

  private select(i: number): void {
    this.selected = i;
    this.render();
    this.page.querySelector<HTMLElement>(`.tv-node[data-node="${i}"]`)?.scrollIntoView({ block: "nearest" });
    this.page.querySelector<HTMLElement>(".tv-tree")?.focus({ preventScroll: true });
  }

  private toggle(i: number): void {
    if (!this.tree?.nodes[i]?.children.length) return;
    if (this.expanded.has(i)) this.expanded.delete(i);
    else this.expanded.add(i);
    this.render();
  }

  /** Opens the nodes along the moves the engine expects (the best child each time). */
  private openBestLine(): void {
    const t = this.tree;
    if (!t) return;
    let k = t.roots.at(-1);
    let last = k ?? -1;
    while (k !== undefined) {
      const n = t.nodes[k]!;
      this.expanded.add(k);
      last = k;
      // The best move: the child that raised the score last (a re-search beats its first try).
      let best: number | undefined;
      let bestScore = -Infinity;
      for (const c of n.children) {
        const child = t.nodes[c]!;
        if (child.kind === "skipped" || child.reason === "stopped") continue;
        if (-child.score > bestScore || (best !== undefined && t.nodes[best]!.move === child.move && -child.score >= bestScore)) {
          bestScore = -child.score;
          best = c;
        }
      }
      k = best;
    }
    this.selected = last;
    this.render();
    this.page.querySelector<HTMLElement>(`.tv-node[data-node="${last}"]`)?.scrollIntoView({ block: "center" });
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.tree || !(e.target as HTMLElement).closest?.(".tv-tree")) return;
    const rows = [...this.page.querySelectorAll<HTMLElement>(".tv-node[data-node]")].map((r) => Number(r.dataset.node));
    const at = rows.indexOf(this.selected);
    if (e.key === "ArrowDown" && at < rows.length - 1) this.select(rows[at + 1]!);
    else if (e.key === "ArrowUp" && at > 0) this.select(rows[at - 1]!);
    else if (e.key === "ArrowRight" && this.selected >= 0 && !this.expanded.has(this.selected)) this.toggle(this.selected);
    else if (e.key === "ArrowLeft" && this.selected >= 0) {
      if (this.expanded.has(this.selected) && this.tree.nodes[this.selected]!.children.length) this.toggle(this.selected);
      else if (this.tree.nodes[this.selected]!.parent >= 0) this.select(this.tree.nodes[this.selected]!.parent);
    } else return;
    e.preventDefault();
  }
}

function sanOf(fen: string, uci: string): string {
  try {
    const c = new Chess(fen);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return m.san;
  } catch {
    return uci;
  }
}
