import { expect, test } from "bun:test"
import { join, relative, resolve, sep } from "node:path"

// The npm launcher follows the compiled entry's rule (omo#17922): every start evaluates bin/omo.js's static import
// graph, so a module only one command needs is imported by the branch that runs it.

const native = resolve(import.meta.dir, "..")
const entry = join(native, "bin", "omo.js")

/** What a branch of the launcher imports when it runs. None of it may be reachable by a static import. */
const LOADED_BY_THEIR_BRANCH = ["bin/lib/setup-import.js"] as const

type Graph = { readonly inputs: Readonly<Record<string, { readonly imports: readonly Edge[] }>> }
type Edge = { readonly path: string; readonly kind: string; readonly external?: boolean }

const label = (path: string): string => relative(native, resolve(path)).split(sep).join("/")

const built = await Bun.build({
  entrypoints: [entry],
  target: "node",
  format: "esm",
  splitting: true,
  metafile: true,
  external: ["#*"],
})
const graph: Graph | undefined = built.metafile
if (graph === undefined) throw new Error("the bundler reported no module graph")
const root = Object.keys(graph.inputs).find((path) => label(path) === "bin/omo.js")
if (root === undefined) throw new Error("the module graph does not hold bin/omo.js")

test("#given the npm launcher #when its static imports are followed #then no module of a single command is reached", () => {
  const reached = new Set([root])
  for (const path of reached) {
    for (const edge of graph.inputs[path]?.imports ?? []) {
      if (edge.kind !== "dynamic-import" && edge.external !== true && graph.inputs[edge.path] !== undefined)
        reached.add(edge.path)
    }
  }
  const labels = new Set([...reached].map(label))
  const known = new Set(Object.keys(graph.inputs).map(label))
  // A renamed or removed command would otherwise pass here unseen.
  expect(LOADED_BY_THEIR_BRANCH.filter((name) => !known.has(name))).toEqual([])
  expect(LOADED_BY_THEIR_BRANCH.filter((name) => labels.has(name))).toEqual([])
})
