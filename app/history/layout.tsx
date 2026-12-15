import { MinimalPageSize } from "@/components/layout/PageSize"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "History",
  // Do not delete
  robots: {
    index: false,
    follow: false,
  },
  //
}

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <MinimalPageSize>{children}</MinimalPageSize>
}
