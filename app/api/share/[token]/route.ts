import { NextResponse } from "next/server"
import { createDb } from "@/lib/db"
import { emailShares, messages } from "@/lib/schema"
import { desc, eq } from "drizzle-orm"

export const runtime = "edge"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params
    const db = createDb()

    const share = await db.query.emailShares.findFirst({
      where: eq(emailShares.token, token),
      with: {
        email: true,
      },
    })

    if (!share || !share.email) {
      return NextResponse.json({ error: "分享链接不存在或已被撤销" }, { status: 404 })
    }

    const now = Date.now()
    if (share.expiresAt && share.expiresAt.getTime() < now) {
      return NextResponse.json({ error: "该分享链接已过期" }, { status: 410 })
    }

    if (share.email.expiresAt.getTime() < now) {
      return NextResponse.json({ error: "该临时邮箱已过期" }, { status: 410 })
    }

    const messageList = await db.query.messages.findMany({
      where: eq(messages.emailId, share.emailId),
      orderBy: [desc(messages.receivedAt), desc(messages.id)],
      limit: 50,
    })

    return NextResponse.json({
      address: share.email.address,
      allowSend: share.allowSend,
      shareExpiresAt: share.expiresAt ? share.expiresAt.getTime() : null,
      emailExpiresAt: share.email.expiresAt.getTime(),
      messages: messageList.map((msg) => ({
        id: msg.id,
        from_address: msg.fromAddress,
        subject: msg.subject,
        received_at: msg.receivedAt.getTime(),
      })),
    })
  } catch (error) {
    console.error("Failed to fetch shared mailbox:", error)
    return NextResponse.json({ error: "获取分享邮箱失败" }, { status: 500 })
  }
}
