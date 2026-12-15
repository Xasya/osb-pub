import { cn } from "cn"

export default function NotFound() {
  return (
    <main
      className={cn(
        "min-h-screen flex-1 flex items-center justify-center px-6 font-torus-bold",
      )}
    >
      <div className="text-center max-w-md">
        <p className="text-8xl font-medium text-white mb-6">404</p>
        <h1 className="text-3xl font-medium text-white mb-6">Page not found</h1>
      </div>
    </main>
  )
}
