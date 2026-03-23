"use client";

import { useChat } from "ai/react";
import { ArrowUp, Bot, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { siteConfig } from "@/config/site.config";
import { cn } from "@/lib/utils";
import { ModelSelector } from "./model-selector";

interface ChatInterfaceProps {
  initialBalance: number;
}

export function ChatInterface({ initialBalance }: ChatInterfaceProps) {
  const t = useTranslations("ai");
  const [selectedModel, setSelectedModel] = useState<string>(siteConfig.ai.defaultModel);
  const [balance, setBalance] = useState(initialBalance);
  const [chatId, setChatId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { messages, input, handleInputChange, handleSubmit, isLoading } = useChat({
    api: "/api/ai/chat",
    body: { modelId: selectedModel, chatId },
    onResponse: (response) => {
      const newChatId = response.headers.get("X-Chat-Id");
      const creditsUsed = response.headers.get("X-Credits-Used");

      if (newChatId && !chatId) setChatId(newChatId);
      if (creditsUsed) setBalance((b) => Math.max(0, b - parseInt(creditsUsed, 10)));
    },
    onError: (error) => {
      const message = error.message;
      if (message.includes("Insufficient credits")) {
        toast.error(t("insufficientCredits"));
      } else {
        toast.error(t("somethingWentWrong"));
      }
    },
  });

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h1 className="font-semibold">{t("title")}</h1>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">{t("creditsLabel", { count: balance })}</span>
          <ModelSelector selectedModel={selectedModel} onModelChange={setSelectedModel} />
        </div>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 p-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-20">
            <Bot className="h-12 w-12 text-muted-foreground mb-4" />
            <h2 className="text-xl font-semibold">{t("howCanIHelp")}</h2>
            <p className="text-muted-foreground mt-2">
              {t("usingModel", { model: selectedModel })} &middot; {siteConfig.ai.creditsPerMessage[selectedModel] ?? 1}{" "}
              {t("creditPerMessage")}
            </p>
          </div>
        ) : (
          <div className="space-y-4 max-w-2xl mx-auto">
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  "flex gap-3",
                  message.role === "user" ? "justify-end" : "justify-start"
                )}
              >
                {message.role === "assistant" && (
                  <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                    <Bot className="h-4 w-4 text-primary-foreground" />
                  </div>
                )}

                <div
                  className={cn(
                    "rounded-lg px-4 py-2 max-w-[80%] text-sm",
                    message.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
                  )}
                >
                  <p className="whitespace-pre-wrap">{message.content}</p>
                </div>

                {message.role === "user" && (
                  <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex gap-3">
                <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                  <Bot className="h-4 w-4 text-primary-foreground" />
                </div>
                <div className="rounded-lg px-4 py-2 bg-muted">
                  <span className="flex gap-1">
                    <span className="animate-bounce">·</span>
                    <span className="animate-bounce [animation-delay:150ms]">·</span>
                    <span className="animate-bounce [animation-delay:300ms]">·</span>
                  </span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </ScrollArea>

      {/* Input */}
      <div className="border-t p-4">
        <form
          onSubmit={(e) => {
            handleSubmit(e);
            setTimeout(scrollToBottom, 100);
          }}
          className="flex gap-2 max-w-2xl mx-auto"
        >
          <Input
            value={input}
            onChange={handleInputChange}
            placeholder={t("placeholder")}
            disabled={isLoading}
            className="flex-1"
          />
          <Button type="submit" size="icon" disabled={isLoading || !input.trim()}>
            <ArrowUp className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
