import Link from 'next/link'
import Image from 'next/image'
import type { PostMeta } from '@/lib/blog/posts'
import { getTopic } from '@/lib/blog/taxonomy'

export const ARROW = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>

export default function PostCard({ post, priority = false }: { post: PostMeta; priority?: boolean }) {
  const topic = getTopic(post.topics[0])
  return (
    <Link href={`/blog/${post.slug}/`} className="ilm-post">
      <div className="ilm-post-img">
        <Image src={post.cover} alt="" width={800} height={520} priority={priority} sizes="(max-width: 560px) 100vw, (max-width: 980px) 50vw, 33vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>
      <div className="ilm-post-body">
        <div className="ilm-post-date">
          <time dateTime={post.isoDate}>{post.date}</time>
          {topic && <span className="ilb-card-topic"> · {topic.label}</span>}
        </div>
        <h3>{post.title}</h3>
        <p>{post.excerpt}</p>
        <span className="ilm-post-more">Read more {ARROW}</span>
      </div>
    </Link>
  )
}
