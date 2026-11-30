import { getRequestContext } from "@cloudflare/next-on-pages"

export type EmailSendProvider = "resend" | "brevo"

export interface SendEmailPayload {
  from: string
  to: string | string[]
  subject: string
  text?: string
  html?: string
  replyTo?: string
}

export interface SendEmailResult {
  id: string
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmailAddress(address: string): boolean {
  return EMAIL_REGEX.test(address.trim())
}

function validateAndNormalize(payload: SendEmailPayload) {
  const recipients = (Array.isArray(payload.to) ? payload.to : [payload.to])
    .map((addr) => addr.trim())
    .filter(Boolean)

  if (recipients.length === 0) {
    throw new Error("请填写收件人邮箱地址")
  }

  for (const addr of recipients) {
    if (!isValidEmailAddress(addr)) {
      throw new Error(`收件人邮箱格式不正确: ${addr}`)
    }
  }

  if (!payload.subject.trim()) {
    throw new Error("请填写邮件主题")
  }

  if (!payload.text?.trim() && !payload.html?.trim()) {
    throw new Error("请填写邮件内容")
  }

  return recipients
}

export async function sendEmail(payload: SendEmailPayload): Promise<SendEmailResult> {
  const env = getRequestContext().env
  const recipients = validateAndNormalize(payload)

  const providerRaw = (await env.SITE_CONFIG.get("EMAIL_SEND_PROVIDER")) || "resend"
  const provider: EmailSendProvider = providerRaw === "brevo" ? "brevo" : "resend"

  if (provider === "brevo") {
    const apiKey = (await env.SITE_CONFIG.get("BREVO_API_KEY")) || process.env.BREVO_API_KEY
    if (!apiKey) {
      throw new Error("未配置 Brevo API Key，请先在「个人中心 → 网站设置」中配置")
    }

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey.trim(),
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify({
        sender: { email: payload.from },
        to: recipients.map((email) => ({ email })),
        replyTo: { email: payload.replyTo || payload.from },
        subject: payload.subject.trim(),
        ...(payload.text ? { textContent: payload.text } : {}),
        ...(payload.html ? { htmlContent: payload.html } : {}),
      }),
    })

    const data = (await response.json().catch(() => ({}))) as {
      messageId?: string
      message?: string
      code?: string
    }

    if (!response.ok) {
      const detail = data.message || `HTTP ${response.status}`
      throw new Error(`Brevo 发信失败: ${detail}`)
    }

    return { id: data.messageId || "" }
  }

  const apiKey = (await env.SITE_CONFIG.get("RESEND_API_KEY")) || process.env.RESEND_API_KEY
  if (!apiKey) {
    throw new Error("未配置 Resend API Key，请先在「个人中心 → 网站设置」中配置")
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey.trim()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: payload.from,
      to: recipients,
      subject: payload.subject.trim(),
      text: payload.text,
      html: payload.html,
      reply_to: payload.replyTo || payload.from,
    }),
  })

  const data = (await response.json().catch(() => ({}))) as {
    id?: string
    message?: string
    name?: string
  }

  if (!response.ok) {
    const detail = data.message || `HTTP ${response.status}`
    throw new Error(`发信失败: ${detail}`)
  }

  return { id: data.id || "" }
}

// 兼容旧导入名称
export const sendEmailViaResend = sendEmail
