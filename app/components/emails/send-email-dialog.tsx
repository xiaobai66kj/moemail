"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Loader2, Send } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

interface SendEmailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  fromAddress: string
  endpoint: string
  onSent?: () => void
}

export function SendEmailDialog({
  open,
  onOpenChange,
  fromAddress,
  endpoint,
  onSent,
}: SendEmailDialogProps) {
  const [to, setTo] = useState("")
  const [subject, setSubject] = useState("")
  const [content, setContent] = useState("")
  const [sending, setSending] = useState(false)
  const { toast } = useToast()

  const handleSend = async () => {
    if (!to.trim() || !subject.trim() || !content.trim()) {
      toast({
        title: "请填写完整信息",
        description: "收件人、主题和邮件内容均不能为空",
        variant: "destructive",
      })
      return
    }

    setSending(true)
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: to.trim(),
          subject: subject.trim(),
          content: content.trim(),
        }),
      })
      const data = (await res.json()) as { success?: boolean; error?: string }

      if (!res.ok) {
        throw new Error(data.error || "发信失败")
      }

      toast({
        title: "发送成功",
        description: `已发送至 ${to.trim()}`,
      })
      setTo("")
      setSubject("")
      setContent("")
      onSent?.()
      onOpenChange(false)
    } catch (error) {
      toast({
        title: "发送失败",
        description: error instanceof Error ? error.message : "请稍后重试",
        variant: "destructive",
      })
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="w-4 h-4 text-primary" />
            发送邮件
          </DialogTitle>
          <DialogDescription>
            发件人：<span className="font-medium text-foreground">{fromAddress}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="send-to">收件人</Label>
            <Input
              id="send-to"
              type="email"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="recipient@example.com"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="send-subject">主题</Label>
            <Input
              id="send-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="请输入邮件主题"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="send-content">正文</Label>
            <textarea
              id="send-content"
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="请输入邮件正文..."
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 resize-y"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>
            取消
          </Button>
          <Button
            onClick={handleSend}
            disabled={sending || !to.trim() || !subject.trim() || !content.trim()}
            className="gap-1.5"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            发送
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
