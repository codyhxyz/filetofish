# Which folders are layers

Shelved 2026-12-29. Notes on an unfinished question, so it can be picked up
without the conversation that produced it. Nothing here is a plan. Two
attempts are live; the idea underneath them is not settled.

## The problem

A filesystem has many levels, and the levels do not mean the same thing twice.
A file some levels down under `~/code` is very different from one under
`~/music`, and two files under `~/code` are closer than that. The tree records
none of this: every edge looks the same.

Three things were wanted at once:

1. **Distance should show.** How far apart two files are in meaning should be
   visible in their fish.
2. **It has to work on the folder you are willing to open.** Usually that is
   one folder (code), and nothing outside it gets read. There should still be
   substantial variation inside it.
3. **A project should be recognisable at a glance.** All the fish from one
   project should plainly belong together.

The first request that led here was smaller: choose a fish's species the way
biology does, by descending domain, phylum and so on, instead of dealing it
from the hash. The redirect that followed is the important part: those ranks
should largely map to the filesystem, and vary with the folder that was loaded.

## What is live

**Ranks from file facts** (`src/taxonomy.mjs`, commit `72cb8fb`). Species comes
from a ladder: how the file came to exist, its medium, format lineage, weight
class, body plan, extension, weight to a doubling, noun. The hash only decides
the individual. Dock and ocean share it. This is the attempt that was
redirected: none of its ranks come from the filesystem. It stayed because it
makes species explainable, but it does not answer the problem above.

**Colour by descent** (`src/lineage.mjs`, commit `adca248`). The hue wheel is
dealt down the directory tree from whatever folder was opened. Rank is where
the files part company, not depth: hallways are skipped, slight folders fold
into their parent, weight is damped so `node_modules` cannot take the wheel.
Details are in `OCEAN.md` under "Hue is descent". This answers 2 and most of 3.
`?hue=kind` puts the old file-type palette back for comparison.

Neither has been looked at in a browser by the session that wrote them. They
passed `npm test` and the build. The palette and the classification ladder on
the catch plate are unjudged.

## The observation that stopped the work

> certain folders represent new layers and certain folders don't

Colour by descent treats every split as the same kind of split. `src` inside a
project is handled exactly like a project inside `code`, only with a smaller
arc. That is wrong in a way mass cannot fix.

## One reading of it: lists and records

This is a proposed interpretation. It was offered and not confirmed; the
answer was "idk". Treat it as a candidate.

- **A list folder** holds many of one kind of thing. `~/code` holds projects,
  `~/music` holds albums. Child names are identifiers. Stepping in answers
  "which one?", and that is a new layer.
- **A record folder** holds the parts of one thing: `src`, `test`, `docs`,
  `node_modules`. Child names are roles. Stepping in answers "which part?",
  which is anatomy and not a new layer.

If that is right, there are two axes and the tree only stores one. Lineage says
which individual a file belongs to. Role says which part of it the file is.
Roles recur across lineages: every project's `test/` is the same role in a
different individual. This is also why far-apart folders can feel grouped.

Two cases do not fit cleanly:

- **Date folders** (`2023/03`) are lists ordered by time. Strata, not kinds.
- **Shelving** (`misc`, `old`, `archive`, `a-m`) is neither. It should probably
  be skipped the way hallways are.

The other reading that was raised and not explored: layers are personal. Some
folders matter more to their owner than their structure shows, and no amount
of name-reading will find that.

## How it might be detected

From names alone, inside what was loaded:

- **Recurrence among cousins.** If the children of sibling folders share names
  (every child of `code` contains `src`, `package.json`, `README`), the
  siblings are instances and their children are roles. If child names are
  unique among their cousins, they are identifiers.
- **Marker files.** `.git`, `package.json`, `Cargo.toml` and the like confirm
  where an individual begins.

Known weak points:

- Opening a single project leaves no cousins to compare against. That case
  would lean on marker files or on a vocabulary of role names, and a vocabulary
  is a dictionary someone has to maintain.
- Individuals nest. A monorepo's `packages/` is a list inside a record, and
  every package in `node_modules` is an individual too. "Stop at the
  individual" needs a rule for which individual.
- The ocean already leaves hidden, system and tool-filled folders out, so some
  markers may never reach the tree.

## What it would change

- **Hue stops at the individual.** A project is one colour. Today its
  subfolders split its arc further.
- **Role gets its own channel.** Body shape was the suggestion, so that every
  project's tests are the same animal in that project's colour. Body shape
  currently carries file kind, so something has to give.
- **Species might follow the folder.** Today colour is lineage and shape is
  file facts. Whether species should come from the tree too was asked and not
  answered.

## Open questions

1. Is list versus record what "layers" meant?
2. Should species come from the folder, or stay a reading of the file?
3. Which channel carries role, and what happens to file kind if it is shape?
4. Colours change with what is opened, and when a top-level folder appears. Is
   "relative to where you stand" right, or should a project keep its colour?
5. Past about twenty sibling projects the hues crowd. What separates them?
6. The dock's catch plate still colours by file kind. Should it know lineage?
7. Do date folders deserve their own treatment (a gradient, not a wheel)?

## Picking it back up

- `src/lineage.mjs`: `colourTree` is where a list/record test would go. It
  already walks the raw tree and decides, per folder, what counts as a branch.
- `src/taxonomy.mjs`: the file-fact ranks, and `genusOf` / `cohortOf`, which
  both surfaces use to pick a noun and a body plan.
- `src/ocean.js`: `buildWorld` deals the colours, `layout` applies them,
  `drawLegend` shows the top split.
- `test/lineage.mjs`, `test/taxonomy.mjs`: fixtures to extend. The lineage
  tests use the ocean's real `buildTree`.
- A quick way to judge any new cut: print it for a real folder before wiring it
  to colour. The first version looked right on fixtures and wrong on this repo,
  where `node_modules` made furniture of `src`.
