/** Memory Chat without AI: shows the stored records that match the question. */

const STOP = new Set(["the", "and", "what", "which", "are", "did", "does", "have", "has", "our", "this", "that", "with", "for", "about", "all", "any", "was", "were", "how", "why", "give", "show", "workspace"])

const terms = (s: string) => (s.toLowerCase().match(/[a-z0-9+#]{3,}/g) ?? []).filter((w) => !STOP.has(w))

export function answerFromRecords<
  D extends { id: string; title: string; summary: string; status: string },
  A extends { id: string; title: string; status: string; priority: string },
  Q extends { id: string; question: string; status: string },
>(message: string, decisions: D[], actionItems: A[], questions: Q[]) {
  const asked = terms(message)
  const wantsDecisions = /decision|decide|chose|choose/i.test(message)
  const wantsActions = /action|task|to-?do|pending/i.test(message)
  const wantsQuestions = /question|unresolved|open|unsure/i.test(message)
  const overview = /overview|summary|everything/i.test(message)

  const match = <T,>(items: T[], text: (item: T) => string, wholeKind: boolean) => {
    const hits = items.filter((item) => asked.some((t) => text(item).toLowerCase().includes(t)))
    return (hits.length ? hits : wholeKind || overview ? items : []).slice(0, 8)
  }

  const d = match(decisions, (x) => `${x.title} ${x.summary}`, wantsDecisions)
  const a = match(actionItems, (x) => x.title, wantsActions)
  const q = match(questions, (x) => x.question, wantsQuestions)

  const lines: string[] = []
  if (d.length) lines.push("Decisions:", ...d.map((x) => `- ${x.title} (${x.status})`))
  if (a.length) lines.push("", "Action items:", ...a.map((x) => `- ${x.title} (${x.status})`))
  if (q.length) lines.push("", "Questions:", ...q.map((x) => `- ${x.question} (${x.status})`))

  return {
    answer: lines.length ? lines.join("\n").trim() : "Nothing saved in this workspace matches those words.",
    sources: {
      decisions: d.map(({ id, title, summary, status }) => ({ id, title, summary, status })),
      actionItems: a.map(({ id, title, status, priority }) => ({ id, title, status, priority })),
      questions: q.map(({ id, question, status }) => ({ id, question, status })),
    },
  }
}
