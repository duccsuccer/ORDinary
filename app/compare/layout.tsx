import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Compare universities — ORDinary',
  description:
    'Compare application windows, fees, NS policies, documents and funding across six Singapore universities for AY2027/28.',
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
