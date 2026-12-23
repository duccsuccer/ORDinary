import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Sources & evidence — ORDinary',
  description:
    'Public evidence matrix, official source links, recorded gaps and verification changelog for ORDinary admissions data.',
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
