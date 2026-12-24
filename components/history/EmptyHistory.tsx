"use client"

import Image from "next/image"

export default function EmptyHistory() {
  return (
    <main className="flex flex-1 items-center justify-center overflow-auto px-6 py-12">
      <div className="flex max-w-md flex-col items-center text-center">
        <Image
          src="/simple.webp"
          alt=""
          className="select-none rounded-xl"
          width={220}
          height={220}
        />
        <p className="mt-6 text-2xl font-semibold text-foreground/90">No runs yet</p>
        <p className="mt-2 leading-relaxed text-foreground/55">
          Finish your first benchmark and it will show up here.
        </p>
      </div>
    </main>
  )
}
