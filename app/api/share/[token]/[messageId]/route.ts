import { NextResponse } from "next/server"
import { createDb } from "@/lib/db"
import { emailShares, messages } from "@/lib/schema"
import { and, eq } from "drizzle-orm"

export const runtime = "edge"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string; messageId: string }> }
) {
  try {
    const { token, messageId } = await params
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

    const message = await db.query.messages.findFirst({
      where: and(
        eq(messages.id, messageId),
        eq(messages.emailId, share.emailId)
      ),
    })

    if (!message) {
      return NextResponse.json({ error: "邮件不存在" }, { status: 404 })
    }

    return NextResponse.json({
      message: {
        id: message.id,
        from_address: message.fromAddress,
        to_address: message.toAddress,
        type: message.type || "received",
        subject: message.subject,
        content: message.content,
        html: message.html,
        received_at: message.receivedAt.getTime(),
      },
    })
  } catch (error) {
    console.error("Failed to fetch shared message:", error)
    return NextResponse.json({ error: "获取邮件详情失败" }, { status: 500 })
  }
}
