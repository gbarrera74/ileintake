import ArchivePage, { archiveMetadata } from '@/components/blog/ArchivePage'
import { archivePageParams } from '@/lib/blog/archives'

export const dynamicParams = false
export const generateStaticParams = () => archivePageParams('place', 'place')

type Props = { params: Promise<{ place: string; n: string }> }

export async function generateMetadata({ params }: Props) {
  const p = await params
  return archiveMetadata('place', p.place, Number(p.n))
}

export default async function Page({ params }: Props) {
  const p = await params
  return <ArchivePage kind="place" k={p.place} page={Number(p.n)} />
}
