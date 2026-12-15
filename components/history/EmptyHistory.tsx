"use client"

import Image from "next/image"

export default function EmptyHistory() {
  return (
    <main className="flex min-h-0 flex-1 items-center justify-center overflow-auto px-6 py-12">
      <div className="flex max-w-md flex-col items-center text-center">
        <div className="mb-6 rounded-2xl border border-accent/20 bg-accent/8 p-3 shadow-2xl shadow-black/20">
          <Image
            src="/simple.webp"
            alt=""
            className="select-none rounded-xl"
            width={220}
            height={220}
          />
        </div>
        <span className="relative text-2xl font-semibold text-zinc-100">No results</span>
      </div>
    </main>
  )
}
