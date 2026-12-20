import { Button } from "@/components/ui/button"
import Link from "next/link"

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-1 flex-col items-center justify-center gap-4 px-6 font-torus-bold">
      <div className="text-center">
        <p className="mb-4 text-8xl font-medium text-foreground">404</p>
        <h1 className="mb-2 text-3xl font-medium text-foreground">Page not found</h1>
      </div>
      <Link href="/">
        <Button className="h-10 rounded-md bg-[#ec5fac] px-6 text-sm font-bold text-white hover:bg-[#d64e93]">
          Home
        </Button>
      </Link>
    </div>
  )
}
