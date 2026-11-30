"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { SendEmailDialog } from "@/components/emails/send-email-dialog"
import { useCopy } from "@/hooks/use-copy"
import { EMAIL_CONFIG } from "@/config"
import { cn } from "@/lib/utils"
import {
  Calendar,
  Copy,
  Eye,
  Inbox,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  ShieldAlert,
  Clock,
} from "lucide-react"

interface SharedMessageItem {
  id: string
  from_address: string
  to_address?: string | null
  type?: "received" | "sent"
  subject: string
  received_at: number
}

interface SharedMessageDetail extends SharedMessageItem {
  content: string
  html: string | null
}

interface SharedMailboxData {
  address: string
  allowSend: boolean
  shareExpiresAt: number | null
  emailExpiresAt: number
  messages: SharedMessageItem[]
  error?: string
}

export function ShareMailboxView({ token }: { token: string }) {
  const [data, setData] = useState<SharedMailboxData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [folder, setFolder] = useState<"received" | "sent">("received")
  const [messageDetail, setMessageDetail] = useState<SharedMessageDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [sendOpen, setSendOpen] = useState(false)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const { copyToClipboard } = useCopy()

  const fetchMailbox = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true)
    try {
      const res = await fetch(`/api/share/${token}?type=${folder}`, { cache: "no-store" })
      const json = (await res.json()) as SharedMailboxData
      if (!res.ok) {
        setError(json.error || "分享链接无效或已过期")
        setData(null)
        return
      }
      setError(null)
      setData(json)
    } catch {
      if (!silent) {
        setError("加载分享邮箱失败，请稍后重试")
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [token, folder])

  useEffect(() => {
    fetchMailbox(false)
    const timer = setInterval(() => {
      fetchMailbox(true)
    }, EMAIL_CONFIG.POLL_INTERVAL)
    return () => clearInterval(timer)
  }, [fetchMailbox])

  useEffect(() => {
    if (!selectedId) {
      setMessageDetail(null)
      return
    }
    let cancelled = false
    const loadDetail = async () => {
      setLoadingDetail(true)
      try {
        const res = await fetch(`/api/share/${token}/${selectedId}`)
        const json = (await res.json()) as { message?: SharedMessageDetail; error?: string }
        if (!cancelled && res.ok && json.message) {
          setMessageDetail(json.message)
        }
      } finally {
        if (!cancelled) setLoadingDetail(false)
      }
    }
    loadDetail()
    return () => {
      cancelled = true
    }
  }, [selectedId, token])

  useEffect(() => {
    if (!messageDetail?.html || !iframeRef.current) return
    const doc = iframeRef.current.contentDocument
    if (!doc) return
    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <base target="_blank">
          <style>
            body {
              margin: 0;
              padding: 16px;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              font-size: 14px;
              line-height: 1.6;
              word-break: break-word;
            }
            img { max-width: 100%; height: auto; }
          </style>
        </head>
        <body>${messageDetail.html}</body>
      </html>
    `)
    doc.close()
  }, [messageDetail])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
          正在加载分享邮箱...
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4">
        <div className="max-w-md w-full bg-background rounded-lg border-2 border-primary/20 p-8 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-destructive mx-auto" />
          <h1 className="text-lg font-semibold">无法访问分享邮箱</h1>
          <p className="text-sm text-muted-foreground">{error || "分享链接不存在或已失效"}</p>
        </div>
      </div>
    )
  }

  const effectiveExpiry = data.shareExpiresAt
    ? Math.min(data.shareExpiresAt, data.emailExpiresAt)
    : data.emailExpiresAt
  const isPermanent = new Date(effectiveExpiry).getFullYear() === 9999

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-4">
        {/* 顶部信息栏 */}
        <div className="bg-background rounded-lg border-2 border-primary/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Mail className="w-5 h-5 text-primary shrink-0" />
              <span className="font-bold text-base truncate">{data.address}</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-primary shrink-0"
                onClick={() => copyToClipboard(data.address)}
                title="复制邮箱地址"
              >
                <Copy className="w-4 h-4" />
              </Button>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                  data.allowSend
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {data.allowSend ? (
                  <>
                    <Send className="w-3 h-3" />
                    可阅读并可发信
                  </>
                ) : (
                  <>
                    <Eye className="w-3 h-3" />
                    仅阅读来信
                  </>
                )}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {isPermanent
                  ? "长期有效"
                  : `有效期至 ${new Date(effectiveExpiry).toLocaleString()}`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchMailbox(false)}
              disabled={refreshing}
              className="gap-1.5"
            >
              <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
              刷新
            </Button>
            {data.allowSend && (
              <Button size="sm" onClick={() => setSendOpen(true)} className="gap-1.5">
                <Send className="w-4 h-4" />
                发信
              </Button>
            )}
          </div>
        </div>

        {/* 邮件列表与内容 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[70vh]">
          <div className="lg:col-span-5 bg-background rounded-lg border-2 border-primary/20 overflow-hidden flex flex-col">
            <div className="p-3 border-b-2 border-primary/20 flex items-center justify-between gap-2">
              {data.allowSend ? (
                <div className="inline-flex items-center rounded-md border border-primary/20 p-0.5 bg-muted/40">
                  <button
                    type="button"
                    onClick={() => {
                      setFolder("received")
                      setSelectedId(null)
                    }}
                    className={cn(
                      "inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors",
                      folder === "received"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Inbox className="w-3 h-3" />
                    收件箱
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFolder("sent")
                      setSelectedId(null)
                    }}
                    className={cn(
                      "inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors",
                      folder === "sent"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Send className="w-3 h-3" />
                    发件箱
                  </button>
                </div>
              ) : (
                <span className="text-sm font-semibold">收件箱</span>
              )}
              <span className="text-xs text-muted-foreground">
                {data.messages.length} 封邮件
              </span>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-primary/10 max-h-[65vh]">
              {data.messages.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  {folder === "sent" ? "暂无已发送邮件" : "暂无来信，系统会自动刷新"}
                </div>
              ) : (
                data.messages.map((msg) => (
                  <div
                    key={msg.id}
                    onClick={() => setSelectedId(msg.id)}
                    className={cn(
                      "p-3 cursor-pointer hover:bg-primary/5 transition-colors",
                      selectedId === msg.id && "bg-primary/10"
                    )}
                  >
                    <p className="font-medium text-sm truncate">{msg.subject || "(无主题)"}</p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="truncate">
                        {folder === "sent" ? `收件人: ${msg.to_address || "-"}` : msg.from_address}
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0">
                        <Calendar className="w-3 h-3" />
                        {new Date(msg.received_at).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-7 bg-background rounded-lg border-2 border-primary/20 overflow-hidden flex flex-col min-h-[420px]">
            <div className="p-3 border-b-2 border-primary/20">
              <span className="text-sm font-semibold">邮件内容</span>
            </div>
            <div className="flex-1 overflow-auto p-4">
              {!selectedId ? (
                <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                  选择左侧一封邮件查看详情
                </div>
              ) : loadingDetail ? (
                <div className="h-full flex items-center justify-center text-sm text-muted-foreground gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  加载邮件内容中...
                </div>
              ) : messageDetail ? (
                <div className="space-y-4 h-full flex flex-col">
                  <div className="border-b border-primary/15 pb-3 space-y-1">
                    <h2 className="text-base font-bold">{messageDetail.subject || "(无主题)"}</h2>
                    <div className="text-xs text-muted-foreground flex flex-wrap gap-3">
                      <span>发件人：{messageDetail.from_address}</span>
                      {messageDetail.to_address && <span>收件人：{messageDetail.to_address}</span>}
                      <span>时间：{new Date(messageDetail.received_at).toLocaleString()}</span>
                    </div>
                  </div>
                  {messageDetail.html ? (
                    <iframe
                      ref={iframeRef}
                      title="shared-email-content"
                      sandbox="allow-same-origin allow-popups"
                      className="w-full flex-1 min-h-[340px] border-0 rounded bg-white"
                    />
                  ) : (
                    <pre className="whitespace-pre-wrap text-sm font-sans break-words">
                      {messageDetail.content}
                    </pre>
                  )}
                </div>
              ) : (
                <div className="text-center text-sm text-muted-foreground">无法加载邮件内容</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {data.allowSend && (
        <SendEmailDialog
          open={sendOpen}
          onOpenChange={setSendOpen}
          fromAddress={data.address}
          endpoint={`/api/share/${token}/send`}
          onSent={() => fetchMailbox(false)}
        />
      )}
    </div>
  )
}
