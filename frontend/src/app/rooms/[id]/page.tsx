"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useParams, useRouter } from "next/navigation";
import { roomService, Room } from "@/services/roomService";
import Link from "next/link";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { io, Socket } from "socket.io-client";

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type OnlineUser = {
  userId: string;
  username: string;
};

type ChatMessage = {
  userId: string;
  username: string;
  message: string;
  timestamp: number;
};

const EMOJIS = ["😀", "😁", "😂", "🤣", "😊", "😍", "😎", "😮", "😢", "😡", "👍", "🙏", "🔥", "✨", "📚", "🧠", "📖", "🫶"];

export default function RoomPage() {
  const { id } = useParams();
  const { user, token, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState("");
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [scale, setScale] = useState<number>(1.0);
  const [isTwoPage, setIsTwoPage] = useState<boolean>(false);
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [highlights, setHighlights] = useState<{ page: number; text: string }[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const socketRef = useRef<Socket | null>(null);
  const readerRef = useRef<HTMLDivElement | null>(null);

  const isHost = user && room && user.id === room.hostId;

  const presenceMap = useMemo(() => {
    const map = new Map<string, OnlineUser>();
    onlineUsers.forEach((u) => map.set(u.userId, u));
    return map;
  }, [onlineUsers]);

  const toggleBookmark = () => {
    if (bookmarks.includes(currentPage)) {
      setBookmarks(bookmarks.filter((p) => p !== currentPage));
    } else {
      setBookmarks([...bookmarks, currentPage]);
    }
  };

  const addHighlight = () => {
    const selection = window.getSelection();
    if (selection && selection.toString()) {
      setHighlights([...highlights, { page: currentPage, text: selection.toString() }]);
    }
  };

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (isAuthenticated && token && typeof id === "string") {
      let socket: any = null;
      let isMounted = true;

      roomService
        .getRoom(id, token)
        .then(async (data) => {
          if (!isMounted) return;
          if (data.isClosed) {
            setError("Room has been closed by the owner.");
            return;
          }
          setRoom(data);
          if (data.currentPage) setCurrentPage(data.currentPage);

          if (data.bookId) {
            try {
              setError("");
              const response = await fetch(
                `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"}/api/multimedia/stream/${data.bookId}`,
                {
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                }
              );

              if (!response.ok) {
                const detail = await response.text();
                throw new Error(detail || "Failed to fetch PDF");
              }

              const blob = await response.blob();
              const url = URL.createObjectURL(blob);
              if (isMounted) setPdfUrl(url);
            } catch (err) {
              const message = err instanceof Error ? err.message : "Failed to fetch PDF";
              if (isMounted) setError(message);
            }
          }

          if (!isMounted) return;

          socket = io(process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000");
          socketRef.current = socket;

          if (user) {
            socket.emit("join-room", {
              roomId: id,
              userId: user.id,
              username: user.username,
            });
          }

          socket.on("page-updated", (pageNumber: number) => {
            setCurrentPage(pageNumber);
          });

          socket.on("room-state", (state: { currentPage: number; bookId?: string; hostId?: string }) => {
            if (state.currentPage) {
              setCurrentPage(state.currentPage);
            }
            setRoom((prev) => (prev ? { ...prev, hostId: state.hostId ?? prev.hostId } : prev));
          });

          socket.on("presence-update", (users: OnlineUser[]) => {
            setOnlineUsers(users);
          });

          socket.on("room-updated", (updatedRoom: Room) => {
            setRoom(updatedRoom);
          });

          socket.on("host-changed", (newHostId: string) => {
            setRoom((prev) => (prev ? { ...prev, hostId: newHostId } : prev));
          });

          socket.on("new-message", (message: ChatMessage) => {
            setMessages((prev) => [...prev, message]);
          });

          socket.on("room-closed", () => {
            router.push("/dashboard");
          });
        })
        .catch(() => {
          if (isMounted) setError("Room not found or access denied.");
        });

      return () => {
        isMounted = false;
        if (socket) {
          socket.disconnect();
          socketRef.current = null;
        }
      };
    }
  }, [id, isAuthenticated, token, user, router]);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  useEffect(() => {
    const handleFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFullscreen);
    return () => document.removeEventListener("fullscreenchange", handleFullscreen);
  }, []);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
  };

  const changePage = (offset: number) => {
    const step = isTwoPage ? offset * 2 : offset;
    const newPage = currentPage + step;
    if (newPage >= 1 && newPage <= numPages) {
      setCurrentPage(newPage);
      if (isHost && socketRef.current) {
        socketRef.current.emit("page-change", { roomId: id, pageNumber: newPage });
      }
    }
  };

  const closeRoom = async () => {
    if (!window.confirm("Are you sure you want to close this room?")) return;
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"}/api/rooms/${id}/close`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Failed to close room");
      if (socketRef.current) {
        socketRef.current.emit("close-room", id);
      }
      router.push("/dashboard");
    } catch {
      alert("Error closing room");
    }
  };

  const toggleFullscreen = async () => {
    if (!readerRef.current) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await readerRef.current.requestFullscreen();
    }
  };

  const transferHost = (newHostId: string) => {
    if (socketRef.current) {
      socketRef.current.emit("transfer-host", { roomId: id, newHostId });
    }
  };

  const sendMessage = () => {
    if (!chatInput.trim() || !socketRef.current || !user) return;
    socketRef.current.emit("chat-message", {
      roomId: id,
      userId: user.id,
      username: user.username,
      message: chatInput.trim(),
    });
    setChatInput("");
  };

  const addEmoji = (emoji: string) => {
    setChatInput((prev) => `${prev}${emoji}`);
    setShowEmojiPicker(false);
  };

  if (isLoading || !isAuthenticated || !room) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        {error ? (
          <div className="text-center">
            <p className="text-red-500 mb-4">{error}</p>
            <Link href="/dashboard" className="button-secondary">Back to Dashboard</Link>
          </div>
        ) : (
          <p className="animate-pulse">Loading room...</p>
        )}
      </div>
    );
  }

  return (
    <div className="h-screen flex overflow-hidden bg-background text-foreground relative">
      {showLeftPanel && (
        <aside className="w-56 border-r border-border flex flex-col surface relative">
          <div className="p-4 border-b border-border flex justify-between items-center">
            <div>
              <Link href="/dashboard" className="text-xs text-muted hover:text-foreground mb-4 block">
                ← Dashboard
              </Link>
              <h2 className="font-semibold text-xs uppercase tracking-wider text-muted">Participants</h2>
            </div>
            <button
              onClick={() => setShowLeftPanel(false)}
              className="p-1 hover:bg-surface-elevated rounded text-muted hover:text-foreground"
              title="Hide Participants"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
          </div>
          <div className="flex-grow overflow-y-auto p-4 space-y-2">
            {room.participants.map((pid) => {
              const online = presenceMap.get(pid);
              const label = online?.username || `User_${pid.slice(0, 4)}`;
              const isCurrentHost = room.hostId === pid;
              return (
                <div key={pid} className="flex items-center gap-2 p-2 rounded-lg hover:bg-surface-elevated">
                  <div className="w-7 h-7 rounded-full bg-accent/20 flex items-center justify-center text-[10px]">
                    {label.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-xs truncate">{label}</span>
                      {isCurrentHost && <span className="text-[10px] text-[var(--primary)]">👑</span>}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className={`w-2 h-2 rounded-full ${online ? "bg-emerald-500" : "bg-muted"}`} />
                      <span className="text-[10px] text-muted-foreground">
                        {online ? "Online" : "Offline"}
                      </span>
                    </div>
                  </div>
                  {isHost && pid !== room.hostId && online && (
                    <button
                      onClick={() => transferHost(pid)}
                      className="text-[10px] text-muted hover:text-foreground"
                    >
                      Make Host
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      )}

      <main className="flex-grow flex flex-col relative bg-[#090908]" ref={readerRef}>
        {!showLeftPanel && (
          <button
            onClick={() => setShowLeftPanel(true)}
            className="absolute left-0 top-1/2 -translate-y-1/2 z-50 p-2 bg-surface border border-l-0 border-border rounded-r-lg shadow-lg text-muted hover:text-foreground hover:bg-surface-elevated transition-colors"
            title="Show Participants"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
          </button>
        )}
        {!showRightPanel && (
          <button
            onClick={() => setShowRightPanel(true)}
            className="absolute right-0 top-1/2 -translate-y-1/2 z-50 p-2 bg-surface border border-r-0 border-border rounded-l-lg shadow-lg text-muted hover:text-foreground hover:bg-surface-elevated transition-colors"
            title="Show Chat"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
        )}
        <div className="p-4 flex justify-between items-center border-b border-border/50">
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-medium">{room.name}</h1>
            <button
              onClick={toggleFullscreen}
              className="text-xs px-2 py-1 rounded border border-border text-muted hover:text-foreground"
            >
              {isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            </button>
          </div>
          {user?.id === room.ownerId && (
            <button
              onClick={closeRoom}
              className="px-3 py-1 bg-red-900/30 text-red-400 hover:bg-red-900/50 border border-red-900/50 rounded text-xs transition-colors"
            >
              Close Room
            </button>
          )}
        </div>

        <div className="flex-grow flex items-center justify-center p-0 overflow-hidden">
          {room.bookId ? (
            <div className="w-full h-full flex flex-col overflow-hidden">
              <div className="p-2 border-b border-border flex items-center justify-between bg-surface/50 backdrop-blur-sm px-4">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setScale((prev) => Math.max(0.5, prev - 0.1))}
                    className="p-1.5 hover:bg-surface-elevated rounded-md transition-colors"
                    title="Zoom Out"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
                  </button>
                  <span className="text-xs font-mono w-10 text-center">{Math.round(scale * 100)}%</span>
                  <button
                    onClick={() => setScale((prev) => Math.min(3, prev + 0.1))}
                    className="p-1.5 hover:bg-surface-elevated rounded-md transition-colors"
                    title="Zoom In"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
                  </button>
                  <div className="w-px h-4 bg-border mx-2" />
                  <button
                    onClick={() => setIsTwoPage(!isTwoPage)}
                    className={`p-1.5 rounded-md transition-colors ${isTwoPage ? "bg-accent text-white" : "hover:bg-surface-elevated"}`}
                    title="Two Page Spread"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M12 2v20"/></svg>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={toggleBookmark}
                    className={`p-1.5 rounded-md transition-colors ${bookmarks.includes(currentPage) ? "text-red-500" : "hover:bg-surface-elevated"}`}
                    title="Bookmark"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill={bookmarks.includes(currentPage) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                  </button>
                  <button
                    onClick={addHighlight}
                    className="p-1.5 hover:bg-surface-elevated rounded-md transition-colors"
                    title="Highlight Selection"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
                  </button>
                </div>
              </div>

              <div className="flex-grow bg-zinc-900 overflow-auto scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-zinc-900 flex justify-center p-8">
                <Document
                  file={pdfUrl}
                  onLoadSuccess={onDocumentLoadSuccess}
                  loading={<div className="text-white animate-pulse">Loading Document...</div>}
                  error={<div className="text-red-500">Failed to load PDF.</div>}
                  className="flex flex-row gap-4"
                >
                  <Page
                    pageNumber={currentPage}
                    scale={scale}
                    className="shadow-2xl ring-1 ring-white/10"
                    renderAnnotationLayer={true}
                    renderTextLayer={true}
                  />
                  {isTwoPage && currentPage + 1 <= numPages && (
                    <Page
                      pageNumber={currentPage + 1}
                      scale={scale}
                      className="shadow-2xl ring-1 ring-white/10"
                      renderAnnotationLayer={true}
                      renderTextLayer={true}
                    />
                  )}
                </Document>
              </div>

              <div className="p-3 border-t border-border flex justify-between items-center bg-surface px-6">
                <div className="flex items-center gap-4">
                  <button
                    className="p-2 hover:bg-surface-elevated rounded-full disabled:opacity-30 disabled:cursor-not-allowed"
                    onClick={() => changePage(-1)}
                    disabled={currentPage <= 1 || !isHost}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6"/></svg>
                  </button>
                  <span className="text-sm font-medium tabular-nums min-w-[80px] text-center">
                    {isTwoPage && currentPage + 1 <= numPages ? `${currentPage}-${currentPage + 1} / ${numPages}` : `${currentPage} / ${numPages}`}
                  </span>
                  <button
                    className="p-2 hover:bg-surface-elevated rounded-full disabled:opacity-30 disabled:cursor-not-allowed"
                    onClick={() => changePage(1)}
                    disabled={(isTwoPage ? currentPage + 1 >= numPages : currentPage >= numPages) || !isHost}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
                  </button>
                </div>
                <div className="flex gap-2">
                  {bookmarks.slice(-3).map((p) => (
                    <button
                      key={p}
                      onClick={() => setCurrentPage(p)}
                      className="text-[10px] bg-red-500/10 text-red-500 px-2 py-0.5 rounded border border-red-500/20"
                    >
                      Pg {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-6xl aspect-video surface-elevated rounded-3xl flex flex-col items-center justify-center border-dashed border-2 border-border shadow-2xl overflow-hidden relative group">
              <div className="text-center p-8">
                <div className="w-20 h-20 bg-surface rounded-full flex items-center justify-center mx-auto mb-6 text-muted group-hover:text-accent transition-colors">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                </div>
                <h3 className="text-xl font-semibold mb-2">Drop multimedia here</h3>
                <p className="text-muted text-sm">Sync video, audio, or images with everyone</p>
              </div>
            </div>
          )}
        </div>
      </main>

      {showRightPanel && (
        <aside className="w-80 border-l border-border flex flex-col surface relative">
          <div className="p-4 border-b border-border flex justify-between items-center">
            <button
              onClick={() => setShowRightPanel(false)}
              className="p-1 hover:bg-surface-elevated rounded text-muted hover:text-foreground"
              title="Hide Chat"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
            </button>
            <h3 className="text-sm font-medium">Chat</h3>
          </div>
          <div className="flex-grow overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <div className="text-xs text-center text-muted my-4">Start the conversation.</div>
            )}
            {messages.map((msg, idx) => (
              <div key={`${msg.timestamp}-${idx}`} className={`p-3 rounded-2xl ${msg.userId === user?.id ? "bg-[var(--primary)]/20" : "bg-surface-elevated"}`}>
                <p className="text-xs font-bold mb-1">{msg.username}</p>
                <p className="text-sm text-foreground break-words">{msg.message}</p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {new Date(msg.timestamp).toLocaleTimeString()}
                </p>
              </div>
            ))}
          </div>
          <div className="p-4 border-t border-border space-y-2">
            {showEmojiPicker && (
              <div className="grid grid-cols-9 gap-2 p-2 bg-background border border-border rounded-lg">
                {EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => addEmoji(emoji)}
                    className="text-lg hover:scale-110 transition-transform"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
            <div className="relative flex items-center gap-2">
              <button
                onClick={() => setShowEmojiPicker((prev) => !prev)}
                className="text-muted hover:text-foreground"
                type="button"
              >
                😊
              </button>
              <input
                type="text"
                placeholder="Send a message..."
                className="input-field w-full"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendMessage();
                }}
              />
              <button
                onClick={sendMessage}
                className="text-muted hover:text-foreground"
                type="button"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
              </button>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
