import { V8, V9, V10, V11 } from "./migrations/index"

export type MigrationTask = {
  version: number
  status: "running" | "done" | "error"
  processed: number
  total: number | null
  error?: string
}

type Listener = () => void

let tasks: readonly MigrationTask[] = []
const listeners = new Set<Listener>()
let timer: ReturnType<typeof setTimeout> | undefined

function flush(): void {
  timer = undefined
  listeners.forEach((listener) => listener())
}

function notify(force = false): void {
  if (force) {
    if (timer !== undefined) clearTimeout(timer)
    flush()
  } else if (timer === undefined) {
    timer = setTimeout(flush, 100)
  }
}

function patch(version: number, update: Partial<MigrationTask>, force = false): void {
  tasks = tasks.map((task) => (task.version === version ? { ...task, ...update } : task))
  notify(force)
}

const progress = {
  start(version: number): void {
    tasks = [
      ...tasks.filter((task) => task.version !== version),
      { version, status: "running", processed: 0, total: null },
    ]
    notify()
  },
  setTotal(version: number, total: number): void {
    patch(version, { total }, true)
  },
  advance(version: number): void {
    const task = tasks.find((item) => item.version === version)
    if (task) patch(version, { processed: task.processed + 1 })
  },
  finish(version: number): void {
    const task = tasks.find((item) => item.version === version)
    if (task?.status === "running") {
      patch(version, { status: "done", processed: task.total ?? task.processed }, true)
    }
  },
  fail(version: number, error: unknown): void {
    patch(
      version,
      {
        status: "error",
        error: error instanceof Error ? error.message : String(error ?? "Unknown error"),
      },
      true,
    )
  },
  skip(version: number): void {
    tasks = tasks.filter((task) => task.version !== version)
    notify(true)
  },
  finishAll(): void {
    tasks.filter((task) => task.status === "running").forEach((task) => progress.finish(task.version))
  },
  failAll(error: unknown): void {
    tasks.filter((task) => task.status === "running").forEach((task) => progress.fail(task.version, error))
  },
}

export const migrationProgress = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  getSnapshot(): readonly MigrationTask[] {
    return tasks
  },
}

export type ToastAdapter = {
  progress(version: number, processed: number, total: number): void
  success(version: number): void
  error(version: number, message: string): void
}

export function bindMigrationToasts(adapter: ToastAdapter): () => void {
  const reported = new Set<number>()

  const sync = () => {
    for (const task of tasks) {
      if (task.total === null || reported.has(task.version)) continue
      if (task.status === "running") {
        adapter.progress(task.version, task.processed, task.total)
        continue
      }

      reported.add(task.version)
      if (task.status === "done") adapter.success(task.version)
      else adapter.error(task.version, task.error ?? "")
    }
  }

  sync()
  return migrationProgress.subscribe(sync)
}

export type MigrationContext = {
  storeName: string
  transaction: IDBTransaction
  forEachRecord: (
    version: number,
    visit: (cursor: IDBCursorWithValue) => void,
    onDone?: () => void,
    workUnitsPerRecord?: number,
  ) => void
  advance: (version: number) => void
  fail: (version: number, error: unknown) => void
}

export type MigrationDefinition = {
  version: number
  run: (context: MigrationContext, onDone?: () => void) => void
}

const STORE = "streamResults"

const migrations: MigrationDefinition[] = [V8, V9, V10, V11]

export function runMigrations(
  transaction: IDBTransaction,
  oldVersion: number,
  newVersion: number,
): void {
  transaction.addEventListener("complete", () => progress.finishAll())
  transaction.addEventListener("abort", () =>
    progress.failAll(transaction.error ?? "Transaction aborted"),
  )

  const context: MigrationContext = {
    storeName: STORE,
    transaction,
    forEachRecord: (version, visit, onDone, workUnitsPerRecord) =>
      forEachRecord(transaction, version, visit, onDone, workUnitsPerRecord),
    advance: progress.advance,
    fail: progress.fail,
  }

  if (oldVersion < 10 && newVersion >= 10) {
    V10.run(context, () => {
      if (newVersion >= 11) V11.run(context)
    })
    return
  }

  for (const migration of migrations) {
    if (migration.version > oldVersion && migration.version <= newVersion) {
      migration.run(context)
    }
  }
}

function forEachRecord(
  transaction: IDBTransaction,
  version: number,
  visit: (cursor: IDBCursorWithValue) => void,
  onDone?: () => void,
  workUnitsPerRecord = 1,
): void {
  const store = transaction.objectStore(STORE)
  progress.start(version)

  const countRequest = store.count()
  countRequest.onerror = () => progress.fail(version, countRequest.error)
  countRequest.onsuccess = () => {
    if (countRequest.result === 0) {
      progress.skip(version)
      onDone?.()
      return
    }

    progress.setTotal(version, countRequest.result * workUnitsPerRecord)

    const request = store.openCursor()
    request.onerror = () => progress.fail(version, request.error)
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) {
        onDone?.()
        return
      }

      visit(cursor)
      progress.advance(version)
      cursor.continue()
    }
  }
}
