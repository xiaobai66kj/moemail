"use client"

import { useState } from "react"
import { EmailList } from "./email-list"
import { MessageList } from "./message-list"
import { MessageView } from "./message-view"
import { SendEmailDialog } from "./send-email-dialog"
import { ShareDialog } from "./share-dialog"
import { cn } from "@/lib/utils"
import { useCopy } from "@/hooks/use-copy"
import { useRolePermission } from "@/hooks/use-role-permission"
import { PERMISSIONS } from "@/lib/permissions"
import { Copy, Send, Share2 } from "lucide-react"
import { Button } from "@/components/ui/button"

interface Email {
  id: string
  address: string
}

export function ThreeColumnLayout() {
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null)
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null)
  const [sendDialogOpen, setSendDialogOpen] = useState(false)
  const [shareDialogOpen, setShareDialogOpen] = useState(false)
  const [messageRefreshKey, setMessageRefreshKey] = useState(0)
  const { copyToClipboard } = useCopy()
  const { checkPermission } = useRolePermission()

  const canSend = checkPermission(PERMISSIONS.SEND_EMAIL)
  const canShare = checkPermission(PERMISSIONS.SHARE_EMAIL)

  const columnClass = "border-2 border-primary/20 bg-background rounded-lg overflow-hidden flex flex-col"
  const headerClass = "p-2 border-b-2 border-primary/20 flex items-center justify-between shrink-0"
  const titleClass = "text-sm font-bold px-2 w-full overflow-hidden"

  // 移动端视图逻辑
  const getMobileView = () => {
    if (selectedMessageId) return "message"
    if (selectedEmail) return "emails"
    return "list"
  }

  const mobileView = getMobileView()

  const copyEmailAddress = () => {
    copyToClipboard(selectedEmail?.address || "")
  }

  const renderEmailActions = () => (
    <div className="flex items-center gap-1 shrink-0">
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 text-primary"
        onClick={copyEmailAddress}
        title="复制邮箱地址"
      >
        <Copy className="size-4" />
      </Button>
      {canSend && (
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-primary"
          onClick={() => setSendDialogOpen(true)}
          title="发送邮件"
        >
          <Send className="size-4" />
        </Button>
      )}
      {canShare && (
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-primary"
          onClick={() => setShareDialogOpen(true)}
          title="分享邮箱"
        >
          <Share2 className="size-4" />
        </Button>
      )}
    </div>
  )

  return (
    <div className="pb-5 pt-20 h-full flex flex-col">
      {/* 桌面端三栏布局 */}
      <div className="hidden lg:grid grid-cols-12 gap-4 h-full min-h-0">
        <div className={cn("col-span-3", columnClass)}>
          <div className={headerClass}>
            <h2 className={titleClass}>我的邮箱</h2>
          </div>
          <div className="flex-1 overflow-auto">
            <EmailList
              onEmailSelect={(email) => {
                setSelectedEmail(email)
                setSelectedMessageId(null)
              }}
              selectedEmailId={selectedEmail?.id}
            />
          </div>
        </div>

        <div className={cn("col-span-4", columnClass)}>
          <div className={headerClass}>
            <div className={titleClass}>
              {selectedEmail ? (
                <div className="w-full flex items-center justify-between gap-2">
                  <span className="truncate min-w-0">{selectedEmail.address}</span>
                  {renderEmailActions()}
                </div>
              ) : (
                "选择邮箱查看消息"
              )}
            </div>
          </div>
          {selectedEmail && (
            <div className="flex-1 overflow-auto">
              <MessageList
                email={selectedEmail}
                onMessageSelect={setSelectedMessageId}
                selectedMessageId={selectedMessageId}
                refreshKey={messageRefreshKey}
              />
            </div>
          )}
        </div>

        <div className={cn("col-span-5", columnClass)}>
          <div className={headerClass}>
            <h2 className={titleClass}>
              {selectedMessageId ? "邮件内容" : "选择邮件查看详情"}
            </h2>
          </div>
          {selectedEmail && selectedMessageId && (
            <div className="flex-1 overflow-auto">
              <MessageView
                emailId={selectedEmail.id}
                messageId={selectedMessageId}
                onClose={() => setSelectedMessageId(null)}
              />
            </div>
          )}
        </div>
      </div>

      {/* 移动端单栏布局 */}
      <div className="lg:hidden h-full min-h-0">
        <div className={cn("h-full", columnClass)}>
          {mobileView === "list" && (
            <>
              <div className={headerClass}>
                <h2 className={titleClass}>我的邮箱</h2>
              </div>
              <div className="flex-1 overflow-auto">
                <EmailList
                  onEmailSelect={(email) => {
                    setSelectedEmail(email)
                  }}
                  selectedEmailId={selectedEmail?.id}
                />
              </div>
            </>
          )}

          {mobileView === "emails" && selectedEmail && (
            <div className="h-full flex flex-col">
              <div className={cn(headerClass, "gap-2")}>
                <button
                  onClick={() => {
                    setSelectedEmail(null)
                  }}
                  className="text-sm text-primary shrink-0"
                >
                  ← 返回
                </button>
                <div className="flex-1 flex items-center justify-end gap-1 min-w-0">
                  <span className="truncate min-w-0 text-sm font-medium text-right">
                    {selectedEmail.address}
                  </span>
                  {renderEmailActions()}
                </div>
              </div>
              <div className="flex-1 overflow-auto">
                <MessageList
                  email={selectedEmail}
                  onMessageSelect={setSelectedMessageId}
                  selectedMessageId={selectedMessageId}
                />
              </div>
            </div>
          )}

          {mobileView === "message" && selectedEmail && selectedMessageId && (
            <div className="h-full flex flex-col">
              <div className={headerClass}>
                <button
                  onClick={() => setSelectedMessageId(null)}
                  className="text-sm text-primary"
                >
                  ← 返回消息列表
                </button>
                <span className="text-sm font-medium">邮件内容</span>
              </div>
              <div className="flex-1 overflow-auto">
                <MessageView
                  emailId={selectedEmail.id}
                  messageId={selectedMessageId}
                  onClose={() => setSelectedMessageId(null)}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedEmail && canSend && (
        <SendEmailDialog
          open={sendDialogOpen}
          onOpenChange={setSendDialogOpen}
          fromAddress={selectedEmail.address}
          endpoint={`/api/emails/${selectedEmail.id}/send`}
          onSent={() => setMessageRefreshKey((k) => k + 1)}
        />
      )}

      {selectedEmail && canShare && (
        <ShareDialog
          open={shareDialogOpen}
          onOpenChange={setShareDialogOpen}
          emailId={selectedEmail.id}
          emailAddress={selectedEmail.address}
        />
      )}
    </div>
  )
}
