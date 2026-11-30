import { ShareMailboxView } from "@/components/share/share-mailbox-view"

export const runtime = "edge"

export default async function SharePage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  return <ShareMailboxView token={token} />
}
