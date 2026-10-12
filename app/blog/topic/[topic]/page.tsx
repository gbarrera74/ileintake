import ArchivePage, { archiveMetadata } from '@/components/blog/ArchivePage'
import { archiveKeys } from '@/lib/blog/archives'

// Scheduled posts add pages (and new years) after the build.
export const dynamicParams = true
export const revalidate = 3600
export const generateStaticParams = () => archiveKeys('topic').map((topic) => ({ topic }))

type Props = { params: Promise<{ topic: string }> }

export async function generateMetadata({ params }: Props) {
  return archiveMetadata('topic', (await params).topic)
}

export default async function Page({ params }: Props) {
  return <ArchivePage kind="topic" k={(await params).topic} />
}
