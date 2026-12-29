import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import type { ChatMessage } from '../types';
import { BlueberryAvatar } from './PixelAssets';

interface RoomChatPanelProps {
  messages: ChatMessage[];
  currentPlayerId: string;
  onSendMessage: (text: string) => void;
  /** 'inline' for Lobby, 'floating' for in-game collapsible drawer */
  variant?: 'inline' | 'floating';
  placeholder?: string;
}

export const RoomChatPanel: React.FC<RoomChatPanelProps> = ({
  messages,
  currentPlayerId,
  onSendMessage,
  variant = 'inline',
  placeholder = 'Nhập tin nhắn rồi nhấn Enter...',
}) => {
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(variant === 'inline');
  const [unread, setUnread] = useState(0);
  const lastSeenCountRef = useRef(messages.length);
  const listEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setUnread(0);
      lastSeenCountRef.current = messages.length;
      listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    } else if (messages.length > lastSeenCountRef.current) {
      const added = messages.length - lastSeenCountRef.current;
      setUnread((u) => u + added);
      lastSeenCountRef.current = messages.length;
    }
  }, [messages.length, open]);

  // Allow pressing "C" or "/" outside inputs in floating mode? Let's keep simple: Escape closes drawer.
  useEffect(() => {
    if (variant !== 'floating' || !open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        inputRef.current?.blur();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [variant, open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onSendMessage(cleaned);
    setDraft('');
  };

  const chatBody = (
    <div className="flex flex-col h-full">
      <div
        className={`flex-1 overflow-y-auto space-y-2 pr-1 ${
          variant === 'inline' ? 'max-h-52 min-h-[120px]' : 'max-h-64 min-h-[180px]'
        }`}
      >
        {messages.length === 0 ? (
          <p className="text-xs font-semibold text-[#8A9CB8] text-center py-6">
            Chưa có tin nhắn nào. Hãy gõ phím chào cả phòng nhé!
          </p>
        ) : (
          messages.slice(-40).map((msg) => {
            const isSystem = msg.kind === 'system';
            const isMine = msg.playerId === currentPlayerId;
            if (isSystem) {
              return (
                <div
                  key={msg.id}
                  className="text-[11px] font-bold text-center text-[#3E8255] dark:text-[#98D8AA] bg-[#E8F7EC] dark:bg-[#172820] rounded-xl px-2.5 py-1.5"
                >
                  {msg.text}
                </div>
              );
            }
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2 text-xs ${isMine ? 'flex-row-reverse' : ''}`}
              >
                <BlueberryAvatar avatarId={msg.avatarId} size={24} className="shrink-0 mt-0.5" />
                <div
                  className={`max-w-[78%] rounded-2xl px-3 py-1.5 ${
                    isMine
                      ? 'bg-[#4A6FA5] text-white'
                      : 'bg-[#F4F7FC] dark:bg-[#101726] text-[#22324A] dark:text-[#E8EFFA] border border-[#DCE6F3] dark:border-[#24324A]'
                  }`}
                >
                  {!isMine && (
                    <span className="block text-[10px] font-bold text-[#4A6FA5] dark:text-[#8FB2E5] mb-0.5">
                      {msg.nickname}
                    </span>
                  )}
                  <span className="break-words leading-snug font-semibold">{msg.text}</span>
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="mt-2.5 flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          maxLength={180}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          className="flex-1 h-10 px-3 rounded-xl bg-[#F4F7FC] dark:bg-[#101726] border-2 border-[#C9D7EA] dark:border-[#2A3A57] text-xs font-semibold text-[#22324A] dark:text-[#E8EFFA] focus:outline-none focus:border-[#4A6FA5]"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Gửi tin nhắn"
          className="btn-tactile h-10 px-3.5 rounded-xl bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );

  if (variant === 'inline') {
    return (
      <div className="bg-white dark:bg-[#182235] rounded-2xl border border-[#E2EAF5] dark:border-[#26344E] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#22324A] dark:text-[#F1F5FB] flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-[#4A6FA5]" />
            <span>Chat phòng chờ (nhấn Enter để gửi)</span>
          </h3>
          <span className="text-[11px] font-mono font-bold text-[#6B7E99] tabular-nums">
            {messages.length} tin
          </span>
        </div>
        {chatBody}
      </div>
    );
  }

  const latestMsg = messages[messages.length - 1];

  return (
    <div className="fixed bottom-4 left-4 z-40 flex flex-col items-start gap-2">
      {!open && latestMsg && unread > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="max-w-[260px] truncate bg-white/95 dark:bg-[#182235]/95 border-2 border-[#4A6FA5] rounded-2xl px-3 py-1.5 text-xs font-bold shadow-lg text-[#22324A] dark:text-[#F1F5FB] cursor-pointer"
        >
          <span className="text-[#4A6FA5] dark:text-[#8FB2E5]">{latestMsg.nickname}: </span>
          <span>{latestMsg.text}</span>
        </button>
      )}

      {open ? (
        <div className="w-[310px] sm:w-[340px] bg-white dark:bg-[#182235] rounded-3xl border-2 border-[#4A6FA5] dark:border-[#4A6FA5]/70 shadow-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#EDF2F9] dark:border-[#24324A] pb-2">
            <h4 className="text-xs font-bold text-[#4A6FA5] dark:text-[#8FB2E5] flex items-center gap-1.5">
              <MessageCircle className="w-4 h-4" />
              <span>Chat trực tiếp trong trận</span>
            </h4>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg hover:bg-[#F4F7FC] dark:hover:bg-[#24324A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {chatBody}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="btn-tactile h-11 px-4 rounded-full bg-[#4A6FA5] hover:bg-[#3A5B8C] border-[#2E4970] text-white text-xs font-bold shadow-lg flex items-center gap-2 cursor-pointer"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Chat</span>
          {unread > 0 && (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FFE066] text-[#22324A] font-mono text-[11px] font-bold flex items-center justify-center">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      )}
    </div>
  );
};
