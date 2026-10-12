import ArchivePage, { archiveMetadata } from '@/components/blog/ArchivePage'
import { archivePageParams } from '@/lib/blog/archives'

// Scheduled posts add pages (and new years) after the build.
export const dynamicParams = true
export const revalidate = 3600
export const generateStaticParams = () => archivePageParams('topic', 'topic')

type Props = { params: Promise<{ topic: string; n: string }> }

export async function generateMetadata({ params }: Props) {
  const p = await params
  return archiveMetadata('topic', p.topic, Number(p.n))
}

export default async function Page({ params }: Props) {
  const p = await params
  return <ArchivePage kind="topic" k={p.topic} page={Number(p.n)} />
}
