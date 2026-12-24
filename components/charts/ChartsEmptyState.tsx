import type { ReactNode } from "react"

import { Kbd } from "@/components/ui/kbd"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"

const FAQ: { question: string; answer: ReactNode }[] = [
  {
    question: "What is unstable rate (UR)?",
    answer: "UR measures how much the intervals between your taps vary. A lower value indicates more consistent timing.",
  },
  {
    question: "Where are my results saved?",
    answer: "Completed runs are saved locally in your browser. You can revisit them on the history page or share a result using a link.",
  },
  {
    question: "How can I disable scrolling with the cursor?",
    answer: (
      <>
        Hold down <Kbd>Ctrl</Kbd>. It also allows you to select text.
      </>
    ),
  },
]

export function ChartsEmptyState({ isMobile }: { isMobile: boolean }) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10" translate="yes">
      {isMobile && (
        <p role="status" className="mb-8 rounded-lg bg-accent/10 px-4 py-3 text-foreground/85">
          Mobile devices aren’t supported. Open this page on a computer with a keyboard.
        </p>
      )}

      <div className="mt-6 text-center">
        <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">
          How fast can you stream?
        </h1>
        <p className="mt-3 leading-relaxed text-foreground/60">
          Press <span className="text-foreground/90">Start</span> or <Kbd>SPACE</Kbd>, then tap your keys.
          <br /> You’ll get your{" "}
          <span className="text-pink-300">BPM</span>, <span className="text-yellow-200">unstable rate</span>{" "}
          and charts showing how your rhythm changed during the run.
        </p>
      </div>

      <section className="mt-14">
        <h2 className="mb-2 text-lg font-semibold text-foreground/90">FAQ</h2>
        <div className="grid items-start gap-x-10 md:grid-cols-2">
          {[0, 1].map((column) => (
            <Accordion key={column} type="multiple">
              {FAQ.filter((_, i) => i % 2 === column).map(({ question, answer }) => (
                <AccordionItem
                  key={question}
                  value={question}
                  className="border-foreground/10"
                >
                  <AccordionTrigger className="py-4 text-sm font-semibold text-foreground/80 hover:text-foreground hover:no-underline">
                    {question}
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 text-sm leading-relaxed text-foreground/55">
                    {answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          ))}
        </div>
      </section>
    </div>
  )
}