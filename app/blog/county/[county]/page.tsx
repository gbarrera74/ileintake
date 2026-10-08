import ArchivePage, { archiveMetadata } from '@/components/blog/ArchivePage'
import { archiveKeys } from '@/lib/blog/archives'

export const dynamicParams = false
export const generateStaticParams = () => archiveKeys('county').map((county) => ({ county }))

type Props = { params: Promise<{ county: string }> }

export async function generateMetadata({ params }: Props) {
  return archiveMetadata('county', (await params).county)
}

export default async function Page({ params }: Props) {
  return <ArchivePage kind="county" k={(await params).county} />
}
