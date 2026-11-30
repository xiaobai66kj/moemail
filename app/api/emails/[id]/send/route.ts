import { NextResponse } from "next/server"
import { createDb } from "@/lib/db"
import { emails, messages } from "@/lib/schema"
import { and, eq } from "drizzle-orm"
import { getUserId } from "@/lib/apiKey"
import { checkPermission } from "@/lib/auth"
import { PERMISSIONS } from "@/lib/permissions"
import { sendEmailViaResend } from "@/lib/send-email"

export const runtime = "edge"

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const canSend = await checkPermission(PERMISSIONS.SEND_EMAIL)
    if (!canSend) {
      return NextResponse.json(
        { error: "仅皇帝和公爵可使用发信功能" },
        { status: 403 }
      )
    }

    const userId = await getUserId()
    const { id } = await params

    const db = createDb()
    const email = await db.query.emails.findFirst({
      where: and(eq(emails.id, id), eq(emails.userId, userId!)),
    })

    if (!email) {
      return NextResponse.json(
        { error: "邮箱不存在或无权限操作" },
        { status: 403 }
      )
    }

    if (email.expiresAt.getTime() < Date.now()) {
      return NextResponse.json(
        { error: "该临时邮箱已过期，无法发信" },
        { status: 400 }
      )
    }

    const body = (await request.json()) as {
      to?: string
      subject?: string
      content?: string
      html?: string
    }

    const toAddress = (body.to || "").trim()
    const subject = (body.subject || "").trim()
    const content = (body.content || "").trim()

    const result = await sendEmailViaResend({
      from: email.address,
      to: toAddress,
      subject,
      text: content,
      html: body.html,
    })

    await db.insert(messages).values({
      emailId: email.id,
      type: "sent",
      fromAddress: email.address,
      toAddress,
      subject,
      content,
      html: body.html || null,
    })

    return NextResponse.json({ success: true, id: result.id })
  } catch (error) {
    console.error("Failed to send email:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "发信失败" },
      { status: 400 }
    )
  }
}
