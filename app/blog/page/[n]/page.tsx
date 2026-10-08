import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import BlogListing from '@/components/blog/BlogListing'
import { allPosts, paginate } from '@/lib/blog/posts'

export const dynamicParams = false

export function generateStaticParams() {
  const { pages } = paginate(allPosts(), 1)
  return Array.from({ length: pages - 1 }, (_, i) => ({ n: String(i + 2) }))
}

type Props = { params: Promise<{ n: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { n } = await params
  return {
    title: `Blog — Page ${n}`,
    description: `Older stories from the Irish Life Experience blog, page ${n}.`,
    alternates: { canonical: `/blog/page/${n}/` },
  }
}

export default async function BlogPageN({ params }: Props) {
  const page = Number((await params).n)
  if (!Number.isInteger(page) || page < 2) notFound()
  return (
    <BlogListing
      posts={allPosts()}
      page={page}
      base="/blog/"
      eyebrow="Blog"
      title={<>News &amp; <em>Stories</em></>}
      name="Blog"
      subtitle={`Older stories from the ILE archive — page ${page}.`}
    />
  )
}
