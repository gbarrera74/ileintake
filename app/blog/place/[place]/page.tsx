import ArchivePage, { archiveMetadata } from '@/components/blog/ArchivePage'
import { archiveKeys } from '@/lib/blog/archives'

export const dynamicParams = false
export const generateStaticParams = () => archiveKeys('place').map((place) => ({ place }))

type Props = { params: Promise<{ place: string }> }

export async function generateMetadata({ params }: Props) {
  return archiveMetadata('place', (await params).place)
}

export default async function Page({ params }: Props) {
  return <ArchivePage kind="place" k={(await params).place} />
}
