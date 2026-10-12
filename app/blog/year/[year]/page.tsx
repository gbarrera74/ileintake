import ArchivePage, { archiveMetadata } from '@/components/blog/ArchivePage'
import { archiveKeys } from '@/lib/blog/archives'

// Scheduled posts add pages (and new years) after the build.
export const dynamicParams = true
export const revalidate = 3600
export const generateStaticParams = () => archiveKeys('year').map((year) => ({ year }))

type Props = { params: Promise<{ year: string }> }

export async function generateMetadata({ params }: Props) {
  return archiveMetadata('year', (await params).year)
}

export default async function Page({ params }: Props) {
  return <ArchivePage kind="year" k={(await params).year} />
}
