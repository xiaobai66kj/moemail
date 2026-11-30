import { NextResponse } from "next/server"
import { getRequestContext } from "@cloudflare/next-on-pages"
import { createDb } from "@/lib/db"
import { emails, messages, webhooks } from "@/lib/schema"
import { eq, sql } from "drizzle-orm"
import PostalMime from "postal-mime"
import { WEBHOOK_CONFIG } from "@/config/webhook"
import { EmailMessage } from "@/lib/webhook"

export const runtime = "edge"

export async function POST(request: Request) {
  try {
    const env = getRequestContext().env
    const secret = await env.SITE_CONFIG.get("INBOUND_SECRET")

    if (!secret) {
      return NextResponse.json(
        { error: "未启用跨账号收信桥接" },
        { status: 503 }
      )
    }

    const authHeader = request.headers.get("authorization") || ""
    if (authHeader !== `Bearer ${secret}`) {
      return NextResponse.json(
        { error: "密钥验证失败" },
        { status: 401 }
      )
    }

    const from = (request.headers.get("x-email-from") || "").trim()
    const to = (request.headers.get("x-email-to") || "").trim()

    if (!from || !to) {
      return NextResponse.json(
        { error: "缺少 X-Email-From 或 X-Email-To 请求头" },
        { status: 400 }
      )
    }

    const rawBuffer = await request.arrayBuffer()
    const parsedMessage = await PostalMime.parse(rawBuffer)

    const db = createDb()
    const targetEmail = await db.query.emails.findFirst({
      where: eq(sql`LOWER(${emails.address})`, to.toLowerCase()),
    })

    if (!targetEmail) {
      return NextResponse.json({
        received: false,
        reason: "email_not_found",
      })
    }

    const [savedMessage] = await db
      .insert(messages)
      .values({
        emailId: targetEmail.id,
        fromAddress: from,
        subject: parsedMessage.subject || "(无主题)",
        content: parsedMessage.text || "",
        html: parsedMessage.html || "",
      })
      .returning()

    if (targetEmail.userId) {
      const webhook = await db.query.webhooks.findFirst({
        where: eq(webhooks.userId, targetEmail.userId),
      })

      if (webhook?.enabled) {
        try {
          await fetch(webhook.url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Webhook-Event": WEBHOOK_CONFIG.EVENTS.NEW_MESSAGE,
            },
            body: JSON.stringify({
              emailId: targetEmail.id,
              messageId: savedMessage.id,
              fromAddress: savedMessage.fromAddress,
              subject: savedMessage.subject,
              content: savedMessage.content,
              html: savedMessage.html,
              receivedAt: savedMessage.receivedAt.toISOString(),
              toAddress: targetEmail.address,
            } as EmailMessage),
          })
        } catch (webhookError) {
          console.error("Failed to send webhook:", webhookError)
        }
      }
    }

    return NextResponse.json({
      received: true,
      messageId: savedMessage.id,
    })
  } catch (error) {
    console.error("Failed to process inbound email:", error)
    return NextResponse.json(
      { error: "处理来信失败" },
      { status: 500 }
    )
  }
}
