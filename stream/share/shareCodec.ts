import { round } from "../core/metrics"
import type { KeyCode, StreamMode, StreamRawEvent, StreamResult } from "../core/types"
import { normalizeKeyBinds, normalizeSingleTapEvents } from "../core/keyBinds"
import { isValidStreamResult } from "../core/validation"

const KEY_MAP: Record<KeyCode, number> = { k1: 0, k2: 1 }
const KEY_UNMAP: KeyCode[] = ["k1", "k2"]
const KEY_BITS = Math.max(1, Math.ceil(Math.log2(KEY_UNMAP.length)))
const TIME_SCALE = 10
const HOLD_SCALE = 0.5
const META_SCALE = 100
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FLAG_ID_UUID = 1 << 0
const FLAG_MODE_TIME = 1 << 1
const FLAG_KEYBINDS = 1 << 2

class BinaryWriter {
  private bytes: number[] = []
  writeUint8(value: number) { this.bytes.push(value & 0xff) }
  writeVarUint(value: number) {
    let v = value
    while (v >= 0x80) { this.bytes.push((v % 128) | 0x80); v = Math.floor(v / 128) }
    this.bytes.push(v)
  }
  writeBytes(bytes: Uint8Array | number[]) { for (let i = 0; i < bytes.length; i++) this.bytes.push(bytes[i]) }
  writeString(value: string) {
    const encoded = new TextEncoder().encode(value)
    this.writeVarUint(encoded.length)
    this.writeBytes(encoded)
  }
  toUint8Array() { return new Uint8Array(this.bytes) }
}

class BinaryReader {
  private pos = 0
  constructor(private view: Uint8Array) { }
  get remaining() { return this.view.length - this.pos }
  readUint8() {
    if (!this.remaining) throw new Error("Unexpected end of share data")
    return this.view[this.pos++]
  }
  readVarUint() {
    let result = 0
    let factor = 1
    for (let i = 0; i < 8; i++) {
      const byte = this.readUint8()
      result += (byte & 0x7f) * factor
      if (!Number.isSafeInteger(result)) throw new Error("Invalid share integer")
      if ((byte & 0x80) === 0) return result
      factor *= 128
    }
    throw new Error("Invalid share integer")
  }
  readBytes(length: number) {
    if (!Number.isSafeInteger(length) || length < 0 || length > this.remaining) throw new Error("Unexpected end of share data")
    const out = this.view.subarray(this.pos, this.pos + length)
    this.pos += length
    return out
  }
  readString() { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(this.readBytes(this.readVarUint())) }
}

function uuidToBytes(id: string) {
  const hex = id.replace(/-/g, "")
  const bytes = new Uint8Array(16)
  for (let i = 0; i < 16; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16)
  return bytes
}
function bytesToUuid(bytes: Uint8Array) {
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
function writeZigZag(w: BinaryWriter, value: number) { w.writeVarUint(value >= 0 ? value * 2 : -value * 2 - 1) }
function readZigZag(r: BinaryReader) {
  const zz = r.readVarUint()
  return zz % 2 === 0 ? zz / 2 : -(zz + 1) / 2
}
function median(values: number[]) {
  if (!values.length) return 0
  return Int32Array.from(values).sort()[values.length >> 1]
}
function packKeys(indices: number[]) {
  const out = new Uint8Array(Math.ceil((indices.length * KEY_BITS) / 8))
  let bitPos = 0
  for (const idx of indices) for (let b = KEY_BITS - 1; b >= 0; b--) {
    if ((idx >> b) & 1) out[bitPos >> 3] |= 1 << (7 - (bitPos & 7))
    bitPos++
  }
  return out
}
function unpackKeys(bytes: Uint8Array, count: number) {
  const out = new Array<number>(count)
  let bitPos = 0
  for (let i = 0; i < count; i++) {
    let value = 0
    for (let b = 0; b < KEY_BITS; b++) {
      value = (value << 1) | ((bytes[bitPos >> 3] >> (7 - (bitPos & 7))) & 1)
      bitPos++
    }
    out[i] = value
  }
  return out
}

export function encodeResult(result: StreamResult): Uint8Array {
  const keyBinds = normalizeKeyBinds(result.keyBinds?.[0], result.keyBinds?.[1])
  const events = normalizeSingleTapEvents(result.events.slice().sort((a, b) => a.timestamp - b.timestamp), keyBinds)
  const normalized = { ...result, ...(keyBinds ? { keyBinds } : { keyBinds: undefined }), events }
  if (!isValidStreamResult(normalized)) throw new Error("Invalid stream result")

  const w = new BinaryWriter()
  let flags = 0
  const isUuid = UUID_RE.test(result.id)
  if (isUuid) flags |= FLAG_ID_UUID
  if (result.mode === "time") flags |= FLAG_MODE_TIME
  if (keyBinds) flags |= FLAG_KEYBINDS
  w.writeUint8(flags)
  if (isUuid) w.writeBytes(uuidToBytes(result.id))
  else w.writeString(result.id)
  if (keyBinds) { w.writeString(keyBinds[0] ?? ""); w.writeString(keyBinds[1] ?? "") }
  w.writeVarUint(Math.floor(result.date / 1000))
  w.writeVarUint(Math.round(result.limit * META_SCALE))
  w.writeVarUint(Math.round(result.duration * META_SCALE))
  w.writeVarUint(events.length)

  const deltas = new Array<number>(events.length)
  const holds = new Array<number>(events.length)
  const miss = new Array<number>(events.length)
  let prev = 0
  let prevKey = 1
  for (let i = 0; i < events.length; i++) {
    const q = Math.round(events[i].timestamp * TIME_SCALE)
    deltas[i] = q - prev
    prev = q
    holds[i] = Math.max(0, Math.round(events[i].hold * HOLD_SCALE))
    const key = KEY_MAP[events[i].key]
    miss[i] = key ^ prevKey ^ 1
    prevKey = key
  }
  const baseDelta = median(deltas)
  w.writeVarUint(baseDelta)
  for (const delta of deltas) writeZigZag(w, delta - baseDelta)
  for (const hold of holds) w.writeVarUint(hold)
  w.writeBytes(packKeys(miss))
  return w.toUint8Array()
}

export function decodeResult(bytes: Uint8Array): StreamResult {
  const r = new BinaryReader(bytes)
  const flags = r.readUint8()
  if (flags & ~(FLAG_ID_UUID | FLAG_MODE_TIME | FLAG_KEYBINDS)) throw new Error("Invalid share flags")
  const id = flags & FLAG_ID_UUID ? bytesToUuid(r.readBytes(16)) : r.readString()
  const keyBinds = flags & FLAG_KEYBINDS ? normalizeKeyBinds(r.readString(), r.readString()) : undefined
  const mode: StreamMode = flags & FLAG_MODE_TIME ? "time" : "clicks"
  const dateSeconds = r.readVarUint()
  if (dateSeconds > Math.floor(Number.MAX_SAFE_INTEGER / 1000)) throw new Error("Invalid share date")
  const date = dateSeconds * 1000
  const limit = r.readVarUint() / META_SCALE
  const duration = r.readVarUint() / META_SCALE
  const n = r.readVarUint()
  const keyByteLength = Math.ceil((n * KEY_BITS) / 8)
  const minimumBytes = 1 + n * 2 + keyByteLength
  if (!Number.isSafeInteger(minimumBytes) || minimumBytes > r.remaining) throw new Error("Invalid share event count")
  const baseDelta = r.readVarUint()
  const deltas = new Array<number>(n)
  const holds = new Array<number>(n)
  for (let i = 0; i < n; i++) deltas[i] = readZigZag(r) + baseDelta
  for (let i = 0; i < n; i++) holds[i] = r.readVarUint()
  const miss = unpackKeys(r.readBytes(keyByteLength), n)
  if (r.remaining !== 0) throw new Error("Unexpected trailing share data")
  let cumulative = 0
  let prevKey = 1
  const events: StreamRawEvent[] = new Array(n)
  for (let i = 0; i < n; i++) {
    const key = miss[i] ^ prevKey ^ 1
    prevKey = key
    if (deltas[i] < 0) throw new Error("Invalid share event timestamp")
    cumulative += deltas[i]
    if (!Number.isSafeInteger(cumulative) || key >= KEY_UNMAP.length) throw new Error("Invalid share event")
    events[i] = { timestamp: round(cumulative / TIME_SCALE, 3), key: KEY_UNMAP[key], hold: round(holds[i] / HOLD_SCALE, 3) }
  }
  const result: StreamResult = { id, date, mode, limit, duration, ...(keyBinds ? { keyBinds } : {}), events: normalizeSingleTapEvents(events, keyBinds) }
  if (!isValidStreamResult(result)) throw new Error("Invalid share result")
  return result
}

export function toBase64Url(bytes: Uint8Array) {
  let binary = ""
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
}
export function fromBase64Url(value: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid share encoding")
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=")
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0))
}
const MAX_DECODED_BYTES = 8 * 1024 * 1024

export async function transformShareBytes(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
  maxOutput = Infinity,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter()
  const writing = writer.write(bytes as BufferSource).then(() => writer.close())
  writing.catch(() => { }) // ошибка придёт через reader

  const reader = stream.readable.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (; ;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (total > maxOutput) throw new Error("Share data too large")
      chunks.push(value)
    }
  } catch (error) {
    await reader.cancel().catch(() => { })
    throw error
  }

  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

export async function decodeShare(value: string): Promise<StreamResult | null> {
  try {
    const raw = await transformShareBytes(
      fromBase64Url(value),
      new DecompressionStream("deflate-raw"),
      MAX_DECODED_BYTES,
    )
    return decodeResult(raw)
  } catch {
    return null
  }
}
export async function isValidScorePayload(value: unknown): Promise<boolean> {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) return false
  return (await decodeShare(value)) !== null
}
