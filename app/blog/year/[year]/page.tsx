import ArchivePage, { archiveMetadata } from '@/components/blog/ArchivePage'
import { archiveKeys } from '@/lib/blog/archives'

export const dynamicParams = false
export const generateStaticParams = () => archiveKeys('year').map((year) => ({ year }))

type Props = { params: Promise<{ year: string }> }

export async function generateMetadata({ params }: Props) {
  return archiveMetadata('year', (await params).year)
}

export default async function Page({ params }: Props) {
  return <ArchivePage kind="year" k={(await params).year} />
}
