import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { calculateResultMetrics } from "@/stream/core/analysis"
import { resolveShare, SHARE_PARAM } from "@/stream/share"
import { APP_TITLE, APP_URL } from "../../layout"
import { formatDate } from "@/components/history/format"

const MAX_PAYLOAD_LENGTH = 100_000
const WORKER_TIMEOUT_MS = 5_000

export const dynamic = "force-dynamic"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ result: string }>
}): Promise<Metadata> {
  const { result: value } = await params
  if (!value || value.length > MAX_PAYLOAD_LENGTH) return {}

  const signal =
    typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(WORKER_TIMEOUT_MS)
      : undefined
  const result = await resolveShare(value, signal).catch(() => null)
  if (!result) return {}

  const metrics = calculateResultMetrics(result)
  const title = `${metrics.bpm.toFixed(2)} bpm • ${metrics.unstableRate.toFixed(2)} ur`
  const description = [
    formatDate(result.date),
    `${result.duration.toFixed(1)}s`,
    `${result.events.length} taps`,
  ].join(" • ")
  const shareUrl = new URL(`/share/${encodeURIComponent(value)}`, APP_URL).toString()
  const image = `/og?${SHARE_PARAM}=${encodeURIComponent(value)}`

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: APP_TITLE,
      url: shareUrl,
      images: [{ url: image, width: 1200, height: 630 }],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  }
}

export default async function SharePage({
  params,
}: {
  params: Promise<{ result: string }>
}) {
  const { result } = await params
  redirect(`/history?${SHARE_PARAM}=${encodeURIComponent(result)}`)
}
