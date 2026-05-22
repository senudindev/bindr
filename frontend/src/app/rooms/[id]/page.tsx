"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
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
  const { theme, toggleTheme } = useTheme();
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
  const [showIntelPanel, setShowIntelPanel] = useState(false);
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
    if (!isLoading && !isAuthenticated) router.push("/login");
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
                { headers: { Authorization: `Bearer ${token}` } }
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

          socket.on("page-updated", (pageNumber: number) => setCurrentPage(pageNumber));
          socket.on("room-state", (state: { currentPage: number; bookId?: string; hostId?: string }) => {
            if (state.currentPage) setCurrentPage(state.currentPage);
            setRoom((prev) => (prev ? { ...prev, hostId: state.hostId ?? prev.hostId } : prev));
          });
          socket.on("presence-update", (users: OnlineUser[]) => setOnlineUsers(users));
          socket.on("room-updated", (updatedRoom: Room) => setRoom(updatedRoom));
          socket.on("host-changed", (newHostId: string) => {
            setRoom((prev) => (prev ? { ...prev, hostId: newHostId } : prev));
          });
          socket.on("new-message", (message: ChatMessage) => {
            setMessages((prev) => [...prev, message]);
          });
          socket.on("room-closed", () => router.push("/dashboard"));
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
    const handleFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handleFullscreen);
    return () => document.removeEventListener("fullscreenchange", handleFullscreen);
  }, []);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => setNumPages(numPages);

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
      if (socketRef.current) socketRef.current.emit("close-room", id);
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
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-parchment)]">
        {error ? (
          <div className="text-center">
            <p className="text-red-500 mb-4">{error}</p>
            <Link href="/dashboard" className="button-secondary">Back to Dashboard</Link>
          </div>
        ) : (
          <p className="animate-pulse text-[var(--color-ink-muted)]">Opening your reading room...</p>
        )}
      </div>
    );
  }

  const readingProgress = numPages > 0 ? Math.round((currentPage / numPages) * 100) : 0;

  return (
    <div className="h-screen flex overflow-hidden bg-[var(--color-parchment)] text-[var(--color-ink)] relative">
      {/* ── Left Panel: Participants + Now Reading ── */}
      {showLeftPanel && (
        <aside className="w-60 border-r border-[var(--border)] flex flex-col bg-[var(--surface)]">
          {/* Header */}
          <div className="p-4 border-b border-[var(--border)] flex justify-between items-center">
            <div>
              <Link href="/dashboard" className="text-xs text-[var(--color-ink-faint)] hover:text-[var(--color-leather)] mb-4 block transition-colors">
                ← Dashboard
              </Link>
              <h2 className="font-semibold text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
                Readers
              </h2>
            </div>
            <button
              onClick={() => setShowLeftPanel(false)}
              className="p-1.5 hover:bg-[var(--surface)] rounded-lg text-[var(--color-ink-faint)] hover:text-[var(--color-ink)] transition-colors"
              title="Hide panel"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
          </div>

          {/* Participants */}
          <div className="flex-shrink-0 overflow-y-auto p-4 space-y-1 max-h-[45%] custom-scrollbar">
            {room.participants.map((pid) => {
              const online = presenceMap.get(pid);
              const label = online?.username || `User_${pid.slice(0, 4)}`;
              const isCurrentHost = room.hostId === pid;
              return (
                <div key={pid} className="flex items-center gap-3 p-2 rounded-lg hover:bg-[var(--surface-elevated)] transition-colors">
                  <div className="w-8 h-8 rounded-full bg-[var(--color-leather)]/15 flex items-center justify-center text-xs font-bold text-[var(--color-leather)] font-display">
                    {label.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-medium truncate">{label}</span>
                      {isCurrentHost && <span className="text-[10px]">👑</span>}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className={`w-1.5 h-1.5 rounded-full ${online ? "bg-emerald-500" : "bg-[var(--color-ink-faint)]"}`} />
                      <span className="text-[10px] text-[var(--color-ink-faint)]">
                        {online ? "Online" : "Offline"}
                      </span>
                    </div>
                  </div>
                  {isHost && pid !== room.hostId && online && (
                    <button
                      onClick={() => transferHost(pid)}
                      className="text-[10px] text-[var(--color-ink-faint)] hover:text-[var(--color-leather)] transition-colors"
                    >
                      Promote
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* ── Now Reading Tracker ── */}
          <div className="border-t border-[var(--border)] flex-1 flex flex-col">
            <div className="p-4">
              <h3 className="text-xs uppercase tracking-wider text-[var(--color-ink-faint)] font-semibold mb-3">
                Now Reading
              </h3>
              <div className="space-y-4">
                {/* Progress bar */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs text-[var(--color-ink-muted)]">Progress</span>
                    <span className="text-xs font-bold text-[var(--color-leather)]">{readingProgress}%</span>
                  </div>
                  <div className="w-full h-2 bg-[var(--surface)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--color-leather)] rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${readingProgress}%` }}
                    />
                  </div>
                </div>

                {/* Page info */}
                <div className="bg-[var(--surface-elevated)] rounded-xl p-3 border border-[var(--border)]">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--color-ink-faint)] mb-1">Current Page</p>
                  <p className="text-2xl font-display font-bold text-[var(--color-ink)]">
                    {currentPage}
                    <span className="text-sm text-[var(--color-ink-faint)] font-normal ml-1">/ {numPages}</span>
                  </p>
                </div>

                {/* Bookmarks */}
                {bookmarks.length > 0 && (
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[var(--color-ink-faint)] mb-2 font-semibold">
                      Bookmarks
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {bookmarks.map((p) => (
                        <button
                          key={p}
                          onClick={() => setCurrentPage(p)}
                          className={`text-[10px] px-2 py-1 rounded-lg border transition-colors ${
                            p === currentPage
                              ? "bg-[var(--color-leather)] text-white border-[var(--color-leather)]"
                              : "bg-[var(--surface)] text-[var(--color-ink-muted)] border-[var(--border)] hover:border-[var(--color-leather)]"
                          }`}
                        >
                          Pg {p}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Theme toggle at bottom */}
            <div className="mt-auto p-4 border-t border-[var(--border)]">
              <button
                onClick={toggleTheme}
                className="theme-toggle w-full justify-center text-xs"
              >
                <span>{theme === "light" ? "☀️" : "🌙"}</span>
                <div className="theme-toggle-track">
                  <div className="theme-toggle-thumb" />
                </div>
                <span className="text-[var(--color-ink-faint)]">
                  {theme === "light" ? "Light" : "Dark"}
                </span>
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* ── Main Reader ── */}
      <main className="flex-grow flex flex-col relative bg-[var(--color-parchment-warm)]" ref={readerRef}>
        {/* Show panel buttons */}
        {!showLeftPanel && (
          <button
            onClick={() => setShowLeftPanel(true)}
            className="absolute left-0 top-1/2 -translate-y-1/2 z-50 p-2.5 bg-[var(--surface-elevated)] border border-l-0 border-[var(--border)] rounded-r-xl shadow-md text-[var(--color-ink-muted)] hover:text-[var(--color-leather)] hover:bg-[var(--surface)] transition-all"
            title="Show Readers"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
          </button>
        )}
        {!showRightPanel && (
          <button
            onClick={() => setShowRightPanel(true)}
            className="absolute right-0 top-1/2 -translate-y-1/2 z-50 p-2.5 bg-[var(--surface-elevated)] border border-r-0 border-[var(--border)] rounded-l-xl shadow-md text-[var(--color-ink-muted)] hover:text-[var(--color-leather)] hover:bg-[var(--surface)] transition-all"
            title="Show Chat"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
        )}

        {/* Top bar */}
        <div className="p-3 flex justify-between items-center border-b border-[var(--border)]/60 bg-[var(--surface-elevated)]">
          <div className="flex items-center gap-3">
            <h1 className="text-sm font-display font-semibold">{room.name}</h1>
            <div className="flex items-center gap-2">
              <button
                onClick={toggleFullscreen}
                className="text-xs px-3 py-1.5 rounded-lg border border-[var(--border)] text-[var(--color-ink-muted)] hover:text-[var(--color-leather)] hover:border-[var(--color-leather)]/50 transition-all bg-[var(--surface)]"
              >
                {isFullscreen ? "Exit Fullscreen" : "⛶ Fullscreen"}
              </button>
              <button
                onClick={() => setShowIntelPanel(!showIntelPanel)}
                className={`text-xs px-3 py-1.5 rounded-lg border transition-all ${
                  showIntelPanel
                    ? "bg-[var(--color-leather)] text-white border-[var(--color-leather)]"
                    : "bg-[var(--surface)] text-[var(--color-ink-muted)] border-[var(--border)] hover:text-[var(--color-leather)] hover:border-[var(--color-leather)]/50"
                }`}
              >
                📊 Intel
              </button>
            </div>
          </div>
          {user?.id === room.ownerId && (
            <button
              onClick={closeRoom}
              className="px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 rounded-lg text-xs font-medium transition-colors"
            >
              Close Room
            </button>
          )}
        </div>

        {/* ── Book Intelligence Panel (spring animated) ── */}
        {showIntelPanel && (
          <div className="book-intel-panel mx-4 mt-2 spring-in">
            <div className="p-5">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-display font-semibold text-[var(--color-leather)]">
                  Book Intelligence
                </h3>
                <button
                  onClick={() => setShowIntelPanel(false)}
                  className="text-[var(--color-ink-faint)] hover:text-[var(--color-ink)] transition-colors"
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-[var(--surface)] rounded-xl p-4 text-center">
                  <p className="text-2xl font-display font-bold text-[var(--color-leather)]">{numPages}</p>
                  <p className="text-[10px] uppercase tracking-wider text-[var(--color-ink-faint)] mt-1">Total Pages</p>
                </div>
                <div className="bg-[var(--surface)] rounded-xl p-4 text-center">
                  <p className="text-2xl font-display font-bold text-[var(--color-gold)]">{readingProgress}%</p>
                  <p className="text-[10px] uppercase tracking-wider text-[var(--color-ink-faint)] mt-1">Completed</p>
                </div>
                <div className="bg-[var(--surface)] rounded-xl p-4 text-center">
                  <p className="text-2xl font-display font-bold text-[var(--color-sage)]">{onlineUsers.length}</p>
                  <p className="text-[10px] uppercase tracking-wider text-[var(--color-ink-faint)] mt-1">Readers Online</p>
                </div>
                <div className="bg-[var(--surface)] rounded-xl p-4 text-center">
                  <p className="text-2xl font-display font-bold text-[var(--color-rust)]">{bookmarks.length}</p>
                  <p className="text-[10px] uppercase tracking-wider text-[var(--color-ink-faint)] mt-1">Bookmarks</p>
                </div>
              </div>
              {/* Highlights */}
              {highlights.length > 0 && (
                <div className="mt-4 pt-4 border-t border-[var(--border)]">
                  <p className="text-xs uppercase tracking-wider text-[var(--color-ink-faint)] font-semibold mb-2">
                    Highlights ({highlights.length})
                  </p>
                  <div className="space-y-2 max-h-32 overflow-y-auto custom-scrollbar">
                    {highlights.slice(-5).map((h, i) => (
                      <div key={i} className="text-xs text-[var(--color-ink-muted)] bg-[var(--surface)] rounded-lg p-2 border-l-2 border-[var(--color-gold)]">
                        <span className="text-[var(--color-ink-faint)]">Pg {h.page}:</span> &ldquo;{h.text.slice(0, 100)}{h.text.length > 100 ? "…" : ""}&rdquo;
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PDF Viewer */}
        <div className="flex-grow flex items-center justify-center p-0 overflow-hidden">
          {room.bookId ? (
            <div className="w-full h-full flex flex-col overflow-hidden">
              {/* Toolbar */}
              <div className="p-2 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface)]/50 backdrop-blur-sm px-4">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setScale((prev) => Math.max(0.5, prev - 0.1))}
                    className="p-1.5 hover:bg-[var(--surface-elevated)] rounded-lg transition-colors text-[var(--color-ink-muted)]"
                    title="Zoom Out"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
                  </button>
                  <span className="text-xs font-mono w-10 text-center text-[var(--color-ink-muted)]">{Math.round(scale * 100)}%</span>
                  <button
                    onClick={() => setScale((prev) => Math.min(3, prev + 0.1))}
                    className="p-1.5 hover:bg-[var(--surface-elevated)] rounded-lg transition-colors text-[var(--color-ink-muted)]"
                    title="Zoom In"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
                  </button>
                  <div className="w-px h-4 bg-[var(--border)] mx-2" />
                  <button
                    onClick={() => setIsTwoPage(!isTwoPage)}
                    className={`p-1.5 rounded-lg transition-colors ${isTwoPage ? "bg-[var(--color-leather)] text-white" : "hover:bg-[var(--surface-elevated)] text-[var(--color-ink-muted)]"}`}
                    title="Two Page Spread"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M12 2v20"/></svg>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={toggleBookmark}
                    className={`p-1.5 rounded-lg transition-colors ${bookmarks.includes(currentPage) ? "text-red-500 bg-red-50" : "hover:bg-[var(--surface-elevated)] text-[var(--color-ink-muted)]"}`}
                    title="Bookmark"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill={bookmarks.includes(currentPage) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                  </button>
                  <button
                    onClick={addHighlight}
                    className="p-1.5 hover:bg-[var(--surface-elevated)] rounded-lg transition-colors text-[var(--color-ink-muted)]"
                    title="Highlight Selection"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
                  </button>
                </div>
              </div>

              {/* PDF content */}
              <div className="flex-grow bg-[var(--color-parchment-deep)] overflow-auto custom-scrollbar flex justify-center p-8">
                <Document
                  file={pdfUrl}
                  onLoadSuccess={onDocumentLoadSuccess}
                  loading={<div className="text-[var(--color-ink-muted)] animate-pulse font-display">Opening manuscript...</div>}
                  error={<div className="text-red-500">Failed to load document.</div>}
                  className="flex flex-row gap-4"
                >
                  <Page
                    pageNumber={currentPage}
                    scale={scale}
                    className="shadow-xl"
                    renderAnnotationLayer={true}
                    renderTextLayer={true}
                  />
                  {isTwoPage && currentPage + 1 <= numPages && (
                    <Page
                      pageNumber={currentPage + 1}
                      scale={scale}
                      className="shadow-xl"
                      renderAnnotationLayer={true}
                      renderTextLayer={true}
                    />
                  )}
                </Document>
              </div>

              {/* Bottom nav */}
              <div className="p-3 border-t border-[var(--border)] flex justify-between items-center bg-[var(--surface-elevated)] px-6">
                <div className="flex items-center gap-4">
                  <button
                    className="p-2 hover:bg-[var(--surface)] rounded-full disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-[var(--color-ink-muted)]"
                    onClick={() => changePage(-1)}
                    disabled={currentPage <= 1 || !isHost}
                    title="Previous page"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6"/></svg>
                  </button>
                  <span className="text-sm font-medium tabular-nums min-w-[80px] text-center">
                    {isTwoPage && currentPage + 1 <= numPages
                      ? `${currentPage}–${currentPage + 1} / ${numPages}`
                      : `${currentPage} / ${numPages}`}
                  </span>
                  <button
                    className="p-2 hover:bg-[var(--surface)] rounded-full disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-[var(--color-ink-muted)]"
                    onClick={() => changePage(1)}
                    disabled={(isTwoPage ? currentPage + 1 >= numPages : currentPage >= numPages) || !isHost}
                    title="Next page"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
                  </button>
                </div>
                <div className="flex gap-2">
                  {bookmarks.slice(-3).map((p) => (
                    <button
                      key={p}
                      onClick={() => setCurrentPage(p)}
                      className="text-[10px] bg-red-50 text-red-600 px-2 py-1 rounded-lg border border-red-200 hover:bg-red-100 transition-colors"
                    >
                      Pg {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-4xl aspect-video surface-elevated rounded-3xl flex flex-col items-center justify-center border-dashed border-2 border-[var(--border)] mx-4">
              <div className="text-center p-8">
                <div className="w-20 h-20 bg-[var(--surface)] rounded-full flex items-center justify-center mx-auto mb-6 text-[var(--color-ink-faint)]">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                </div>
                <h3 className="text-xl font-display font-semibold mb-2">No document loaded</h3>
                <p className="text-[var(--color-ink-muted)] text-sm">Upload a PDF from the Control Panel to begin.</p>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ── Right Panel: Chat ── */}
      {showRightPanel && (
        <aside className="w-80 border-l border-[var(--border)] flex flex-col bg-[var(--surface)]">
          <div className="p-4 border-b border-[var(--border)] flex justify-between items-center">
            <h3 className="text-sm font-display font-semibold">Chat</h3>
            <button
              onClick={() => setShowRightPanel(false)}
              className="p-1.5 hover:bg-[var(--surface-elevated)] rounded-lg text-[var(--color-ink-faint)] hover:text-[var(--color-ink)] transition-colors"
              title="Hide Chat"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
            </button>
          </div>
          <div className="flex-grow overflow-y-auto p-4 space-y-3 custom-scrollbar">
            {messages.length === 0 && (
              <div className="text-xs text-center text-[var(--color-ink-faint)] my-4 italic">
                The margins are quiet. Say something.
              </div>
            )}
            {messages.map((msg, idx) => (
              <div
                key={`${msg.timestamp}-${idx}`}
                className={`p-3 rounded-2xl ${
                  msg.userId === user?.id
                    ? "bg-[var(--color-leather)]/10 border border-[var(--color-leather)]/20 ml-4"
                    : "bg-[var(--surface-elevated)] border border-[var(--border)] mr-4"
                }`}
              >
                <p className="text-xs font-bold mb-1 text-[var(--color-leather)]">{msg.username}</p>
                <p className="text-sm break-words">{msg.message}</p>
                <p className="text-[10px] text-[var(--color-ink-faint)] mt-1">
                  {new Date(msg.timestamp).toLocaleTimeString()}
                </p>
              </div>
            ))}
          </div>
          <div className="p-4 border-t border-[var(--border)] space-y-2">
            {showEmojiPicker && (
              <div className="grid grid-cols-9 gap-2 p-2 bg-[var(--surface-elevated)] border border-[var(--border)] rounded-xl shadow-sm">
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
                className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors"
                type="button"
              >
                😊
              </button>
              <input
                type="text"
                placeholder="Write in the margins..."
                className="input-field w-full text-sm"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendMessage();
                }}
              />
              <button
                onClick={sendMessage}
                className="text-[var(--color-ink-muted)] hover:text-[var(--color-leather)] transition-colors"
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
