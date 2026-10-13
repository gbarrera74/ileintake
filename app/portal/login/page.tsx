import { redirect } from 'next/navigation'

// Kept so old links still work: everyone signs in at /login/.
export default async function FamilyLoginRedirect({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams
  redirect(expired ? '/login/?expired=1' : '/login/')
}
