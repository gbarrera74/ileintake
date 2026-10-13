import { redirect } from 'next/navigation'

// Kept so bookmarks still work: everyone signs in at /login/.
export default async function StaffLoginRedirect({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams
  redirect(expired ? '/login/?as=staff&expired=1' : '/login/?as=staff')
}
