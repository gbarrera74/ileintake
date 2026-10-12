import type { Metadata } from 'next'
import BlogListing from '@/components/blog/BlogListing'
import { allPosts } from '@/lib/blog/posts'

export const revalidate = 3600 // scheduled posts appear on their date

export const metadata: Metadata = {
  title: 'Blog — Stories From Every ILE Summer',
  description:
    'Nearly two decades of stories from the Irish Life Experience — daily summer diaries, alumni advice, Irish culture, and introductions to the team. Search by topic, place, or year.',
  alternates: { canonical: '/blog/', types: { 'application/rss+xml': '/blog/feed.xml' } },
}

export default function BlogPage() {
  return (
    <BlogListing
      posts={allPosts()}
      page={1}
      base="/blog/"
      eyebrow="Blog"
      title={<>News &amp; <em>Stories</em></>}
      name="Blog"
      subtitle="Daily diaries from every ILE summer, alumni advice, Irish culture, and the people behind the program."
    />
  )
}
