import ArchivePage, { archiveMetadata } from '@/components/blog/ArchivePage'
import { archivePageParams } from '@/lib/blog/archives'

// Scheduled posts add pages (and new years) after the build.
export const dynamicParams = true
export const revalidate = 3600
export const generateStaticParams = () => archivePageParams('year', 'year')

type Props = { params: Promise<{ year: string; n: string }> }

export async function generateMetadata({ params }: Props) {
  const p = await params
  return archiveMetadata('year', p.year, Number(p.n))
}

export default async function Page({ params }: Props) {
  const p = await params
  return <ArchivePage kind="year" k={p.year} page={Number(p.n)} />
}
