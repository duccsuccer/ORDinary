// Facts and tasks reference the zero-based position in their university's sources.
export const source = (checked: string, title: string, url: string, evidence: string) => ({ title, url, checked, evidence })
export const fact = (source: number, label: string, text: string) => ({ label, text, source })
export const doc = (source: number, task: string) => ({ task, source })
