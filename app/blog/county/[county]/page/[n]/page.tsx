import ArchivePage, { archiveMetadata } from '@/components/blog/ArchivePage'
import { archivePageParams } from '@/lib/blog/archives'

export const dynamicParams = false
export const generateStaticParams = () => archivePageParams('county', 'county')

type Props = { params: Promise<{ county: string; n: string }> }

export async function generateMetadata({ params }: Props) {
  const p = await params
  return archiveMetadata('county', p.county, Number(p.n))
}

export default async function Page({ params }: Props) {
  const p = await params
  return <ArchivePage kind="county" k={p.county} page={Number(p.n)} />
}
