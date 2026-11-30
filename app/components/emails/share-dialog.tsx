"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Copy, Loader2, Share2, Trash2, Link2, Send, Eye } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useCopy } from "@/hooks/use-copy"

interface ShareItem {
  id: string
  token: string
  allowSend: boolean
  expiresAt: number | null
  createdAt: number
}

interface ShareDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  emailId: string
  emailAddress: string
}

const EXPIRY_OPTIONS = [
  { value: "1h", label: "1 小时" },
  { value: "24h", label: "24 小时" },
  { value: "7d", label: "7 天" },
  { value: "30d", label: "30 天" },
  { value: "never", label: "长期（随邮箱过期）" },
]

export function ShareDialog({
  open,
  onOpenChange,
  emailId,
  emailAddress,
}: ShareDialogProps) {
  const [shares, setShares] = useState<ShareItem[]>([])
  const [loading, setLoading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [expiresIn, setExpiresIn] = useState("24h")
  const [allowSend, setAllowSend] = useState(false)
  const { toast } = useToast()
  const { copyToClipboard } = useCopy()

  const fetchShares = useCallback(async () => {
    if (!emailId) return
    setLoading(true)
    try {
      const res = await fetch(`/api/emails/${emailId}/shares`)
      const data = (await res.json()) as { shares?: ShareItem[]; error?: string }
      if (!res.ok) throw new Error(data.error || "获取分享链接失败")
      setShares(data.shares || [])
    } catch (error) {
      toast({
        title: "加载失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }, [emailId, toast])

  useEffect(() => {
    if (open && emailId) {
      fetchShares()
    }
  }, [open, emailId, fetchShares])

  const getShareUrl = (token: string) => {
    if (typeof window === "undefined") return `/share/${token}`
    return `${window.location.origin}/share/${token}`
  }

  const handleCreate = async () => {
    setCreating(true)
    try {
      const res = await fetch(`/api/emails/${emailId}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expiresIn, allowSend }),
      })
      const data = (await res.json()) as { share?: ShareItem; error?: string }
      if (!res.ok || !data.share) {
        throw new Error(data.error || "创建分享链接失败")
      }

      setShares((prev) => [data.share!, ...prev])
      const url = getShareUrl(data.share.token)
      copyToClipboard(url)
      toast({
        title: "分享链接已创建并复制",
        description: allowSend ? "权限：可阅读并可发信" : "权限：仅阅读来信",
      })
    } catch (error) {
      toast({
        title: "创建失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setCreating(false)
    }
  }

  const handleDelete = async (shareId: string) => {
    setDeletingId(shareId)
    try {
      const res = await fetch(`/api/emails/${emailId}/shares/${shareId}`, {
        method: "DELETE",
      })
      if (!res.ok) {
        const data = (await res.json()) as { error?: string }
        throw new Error(data.error || "撤销失败")
      }
      setShares((prev) => prev.filter((s) => s.id !== shareId))
      toast({
        title: "已撤销分享链接",
      })
    } catch (error) {
      toast({
        title: "撤销失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-primary" />
            分享临时邮箱
          </DialogTitle>
          <DialogDescription className="truncate">
            邮箱：<span className="font-medium text-foreground">{emailAddress}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="rounded-lg border border-primary/20 p-4 space-y-3.5 bg-primary/5">
            <div className="flex items-center justify-between gap-4">
              <Label className="text-sm shrink-0">链接有效期</Label>
              <Select value={expiresIn} onValueChange={setExpiresIn}>
                <SelectTrigger className="w-44 h-8 text-xs bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPIRY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="share-allow-send" className="text-sm">
                  开启发信权限
                </Label>
                <p className="text-xs text-muted-foreground">
                  关闭时访客仅能阅读来信，无法以此邮箱发信
                </p>
              </div>
              <Switch
                id="share-allow-send"
                checked={allowSend}
                onCheckedChange={setAllowSend}
              />
            </div>

            <Button
              onClick={handleCreate}
              disabled={creating}
              className="w-full gap-1.5"
              size="sm"
            >
              {creating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Link2 className="w-4 h-4" />
              )}
              生成并复制分享链接
            </Button>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-muted-foreground">
              已创建的分享链接 ({shares.length})
            </div>
            <div className="max-h-56 overflow-y-auto rounded-md border border-primary/15 divide-y divide-primary/10">
              {loading ? (
                <div className="flex items-center justify-center py-6 text-xs text-muted-foreground gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  加载中...
                </div>
              ) : shares.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground">
                  暂无分享链接
                </div>
              ) : (
                shares.map((share) => {
                  const isExpired = share.expiresAt !== null && share.expiresAt < Date.now()
                  const shareUrl = getShareUrl(share.token)
                  return (
                    <div
                      key={share.id}
                      className="flex items-center justify-between gap-2 p-2.5 text-xs hover:bg-primary/5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-medium ${
                              share.allowSend
                                ? "bg-primary/10 text-primary"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {share.allowSend ? (
                              <>
                                <Send className="w-3 h-3" />
                                可发信
                              </>
                            ) : (
                              <>
                                <Eye className="w-3 h-3" />
                                仅阅读
                              </>
                            )}
                          </span>
                          <span className={isExpired ? "text-destructive" : "text-muted-foreground"}>
                            {isExpired
                              ? "已过期"
                              : share.expiresAt
                              ? `有效期至 ${new Date(share.expiresAt).toLocaleString()}`
                              : "随邮箱过期"}
                          </span>
                        </div>
                        <p className="text-muted-foreground truncate font-mono text-[11px]">
                          {shareUrl}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="复制链接"
                          onClick={() => copyToClipboard(shareUrl)}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          title="撤销链接"
                          disabled={deletingId === share.id}
                          onClick={() => handleDelete(share.id)}
                        >
                          {deletingId === share.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </Button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
