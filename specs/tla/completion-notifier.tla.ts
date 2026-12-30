// GeunwooH/oh-my-openagent#1. One background child's completion notice for one run epoch
// (packages/senpi-task/src/completion/notifier.ts). The parent is idle or buffering (compacting) and any
// enqueue can fail. A pending notice is owned by the in-memory buffer, one retry timer, or the reconcile
// that runs on the next session start; a restart drops the buffer and timers.
let parent: "idle" | "buffering" = "idle"
let notified = false
let delivered = 0
let buffered = false
let timer = false
let finished = false
let restarts = 0
let renotified = false

function attempt(ok: boolean): boolean {
  if (!ok) return false
  delivered += 1
  notified = true
  return true
}

export function childFinishes(ok: boolean) {
  if (finished) return
  finished = true
  if (parent === "buffering") {
    buffered = true
    return
  }
  if (!attempt(ok)) timer = true
}

export function notifyAgain(ok: boolean) {
  if (!finished || notified || renotified) return
  renotified = true
  if (parent === "buffering") {
    buffered = true
    return
  }
  if (attempt(ok)) timer = false
  else timer = true
}

export function parentBuffers() {
  if (parent !== "idle") return
  parent = "buffering"
}

export function flush(ok: boolean) {
  if (parent !== "buffering") return
  parent = "idle"
  if (!buffered) return
  buffered = false
  if (!attempt(ok)) timer = true
}

export function retryFires(ok: boolean) {
  if (!timer) return
  timer = false
  if (notified) return
  if (parent === "buffering") {
    buffered = true
    return
  }
  if (!attempt(ok)) timer = true
}

export function restart() {
  if (restarts >= 1) return
  restarts += 1
  buffered = false
  timer = false
  parent = "idle"
  if (finished && !notified) attempt(true)
}

export const deliveredAtMostOnce = () => delivered <= 1
export const pendingHasOwner = () => !finished || notified || buffered || timer || restarts >= 1
