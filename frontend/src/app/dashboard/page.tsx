"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useRouter } from "next/navigation";
import { roomService, Room } from "@/services/roomService";
import { listMultimedia, MultimediaItem } from "@/services/multimediaService";
import Link from "next/link";

/* ── Types ── */
interface ReadingLogEntry {
  id: string;
  bookId: string;
  bookTitle: string;
  reflection: string;
  page: number;
  timestamp: string;
}

const BOOK_COVERS: string[] = [
  "#5c3a21", "#8c5e3c", "#6b4a2e", "#a47148", "#7d5a3c",
  "#4a2c1a", "#3d5a4a", "#6b4a4a", "#5a4a6b", "#2a4a5a",
];

/* ── Helpers ── */
function getBookCoverColor(index: number): string {
  return BOOK_COVERS[index % BOOK_COVERS.length];
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/* ── Component ── */
export default function Dashboard() {
  const { user, token, isAuthenticated, isLoading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [multimedia, setMultimedia] = useState<MultimediaItem[]>([]);
  const [roomName, setRoomName] = useState("");
  const [selectedBookId, setSelectedBookId] = useState<string>("");
  const [isCreating, setIsCreating] = useState(false);
  const [activeTab, setActiveTab] = useState<"library" | "reading-log" | "bookshelf">("library");
  const [readingLog, setReadingLog] = useState<ReadingLogEntry[]>([]);
  const [newReflection, setNewReflection] = useState("");
  const [selectedLogBook, setSelectedLogBook] = useState("");
  const [selectedLogPage, setSelectedLogPage] = useState(1);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.push("/login");
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (isAuthenticated && token) {
      roomService.getRooms(token).then(setRooms).catch(console.error);
      listMultimedia(token).then(setMultimedia).catch(console.error);
    }
  }, [isAuthenticated, token]);

  useEffect(() => {
    const stored = localStorage.getItem("bindr_reading_log");
    if (stored) setReadingLog(JSON.parse(stored));
  }, []);

  const saveReadingLog = (entries: ReadingLogEntry[]) => {
    setReadingLog(entries);
    localStorage.setItem("bindr_reading_log", JSON.stringify(entries));
  };

  const addReadingLogEntry = () => {
    if (!newReflection.trim() || !selectedLogBook) return;
    const book = multimedia.find((m) => m._id === selectedLogBook);
    const entry: ReadingLogEntry = {
      id: Date.now().toString(),
      bookId: selectedLogBook,
      bookTitle: book?.title || "Unknown Book",
      reflection: newReflection.trim(),
      page: selectedLogPage,
      timestamp: new Date().toISOString(),
    };
    saveReadingLog([entry, ...readingLog]);
    setNewReflection("");
    setSelectedLogPage(1);
  };

  const deleteReadingLogEntry = (id: string) => {
    saveReadingLog(readingLog.filter((e) => e.id !== id));
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName || !token) return;
    try {
      setIsCreating(true);
      const newRoom = await roomService.createRoom(roomName, token, selectedBookId || undefined);
      setRooms([...rooms, newRoom]);
      setRoomName("");
      setSelectedBookId("");
      router.push(`/rooms/${newRoom.id}`);
    } catch (error) {
      console.error(error);
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteRoom = async (e: React.MouseEvent, roomId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!token) return;
    if (confirm("Are you sure you want to delete this room?")) {
      try {
        await roomService.closeRoom(roomId, token);
        setRooms(rooms.filter((r) => r.id !== roomId));
      } catch (error) {
        console.error(error);
        alert("Failed to delete room");
      }
    }
  };

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-parchment)]">
        <p className="animate-pulse text-[var(--color-ink-muted)] text-lg">Preparing your library...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-parchment)] text-[var(--color-ink)]">
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* ── Header ── */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-6">
          <div>
            <h1 className="text-4xl md:text-5xl font-display font-bold tracking-tight mb-2">
              Your Library
            </h1>
            <p className="text-lg text-[var(--color-ink-muted)]">
              Welcome back, <span className="font-semibold text-[var(--color-leather)]">{user?.username}</span>
            </p>
          </div>
          <div className="flex items-center gap-4">
            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="theme-toggle"
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            >
              <span className="text-sm">{theme === "light" ? "☀️" : "🌙"}</span>
              <div className="theme-toggle-track">
                <div className="theme-toggle-thumb" />
              </div>
            </button>

            {/* User Avatar */}
            <div className="flex items-center gap-3 bg-[var(--surface-elevated)] px-5 py-2.5 rounded-full border border-[var(--border)] shadow-sm">
              <div className="w-10 h-10 rounded-full bg-[var(--color-leather)] flex items-center justify-center text-[var(--primary-foreground)] font-bold text-lg font-display">
                {user?.username?.charAt(0).toUpperCase() || "U"}
              </div>
              <div className="flex flex-col leading-tight">
                <span className="text-sm font-semibold">{user?.username}</span>
                <span className="text-xs text-[var(--color-ink-faint)] capitalize">{user?.role}</span>
              </div>
            </div>

            {user?.role === "owner" && (
              <Link href="/control-panel" className="button-secondary text-sm px-5 py-2.5">
                Control Panel
              </Link>
            )}
          </div>
        </header>

        {/* ── Tabs ── */}
        <nav className="flex gap-1 mb-10 bg-[var(--surface)] rounded-2xl p-1.5 w-fit border border-[var(--border)]">
          {([
            ["library", "📚 Collection"],
            ["reading-log", "📝 Reading Log"],
            ["bookshelf", "🪵 Bookshelf"],
          ] as const).map(([tab, label]) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                activeTab === tab
                  ? "bg-[var(--surface-elevated)] text-[var(--color-leather)] shadow-sm border border-[var(--border)]"
                  : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* ── Library Hero (Collection Tab) ── */}
        {activeTab === "library" && (
          <>
            {/* Hero */}
            <section className="mb-12">
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[var(--color-leather)] via-[var(--color-leather-dark)] to-[#3d2615] p-10 md:p-14 text-[var(--primary-foreground)]">
                <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_70%_20%,_var(--color-gold)_0.5px,_transparent_0.5px)] bg-[length:28px_28px]" />
                <div className="absolute top-0 right-0 w-64 h-64 bg-[var(--color-gold)]/10 rounded-full translate-x-20 -translate-y-20 blur-3xl" />
                <div className="relative z-10 max-w-2xl">
                  <p className="text-sm uppercase tracking-[0.25em] text-[var(--color-gold-light)]/90 mb-3 font-medium">
                    Aesthetic Library
                  </p>
                  <h2 className="text-3xl md:text-4xl font-display font-bold mb-4 leading-tight">
                    Every great conversation starts with a shared page.
                  </h2>
                  <p className="text-lg text-[var(--color-parchment)]/80 max-w-lg leading-relaxed">
                    Your collection of literary works, ready for collaborative exploration. 
                    Open a room, turn pages together, and let the margins fill with meaning.
                  </p>
                  <div className="flex gap-3 mt-6">
                    <div className="px-4 py-2 bg-white/10 backdrop-blur-sm rounded-full text-sm border border-white/10">
                      {multimedia.length} volumes
                    </div>
                    <div className="px-4 py-2 bg-white/10 backdrop-blur-sm rounded-full text-sm border border-white/10">
                      {rooms.length} active rooms
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-10">
              {/* Now Reading Sidebar */}
              <aside className="lg:col-span-2 space-y-6">
                <div className="surface-elevated rounded-2xl p-6">
                  <h3 className="text-sm uppercase tracking-wider text-[var(--color-ink-faint)] font-semibold mb-4">
                    Now Reading
                  </h3>
                  {rooms.length === 0 ? (
                    <div className="text-center py-8">
                      <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-[var(--surface)] flex items-center justify-center">
                        <span className="text-2xl">📖</span>
                      </div>
                      <p className="text-sm text-[var(--color-ink-muted)]">
                        No active reading sessions.
                      </p>
                      <p className="text-xs text-[var(--color-ink-faint)] mt-1">
                        Create a room to start reading.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {rooms.slice(0, 4).map((room) => (
                        <Link
                          key={room.id}
                          href={`/rooms/${room.id}`}
                          className="flex items-center gap-4 p-3 rounded-xl hover:bg-[var(--surface)] transition-colors group"
                        >
                          <div className="w-10 h-12 rounded-md flex-shrink-0 flex items-center justify-center text-xs font-bold text-white"
                            style={{ background: getBookCoverColor(rooms.indexOf(room)) }}
                          >
                            {room.name.charAt(0)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold truncate group-hover:text-[var(--color-leather)] transition-colors">
                              {room.name}
                            </p>
                            <div className="flex items-center gap-3 mt-1">
                              <span className="flex items-center gap-1 text-xs text-[var(--color-ink-faint)]">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                {room.participants.length}
                              </span>
                              <span className="text-xs text-[var(--color-ink-faint)]">
                                ID: {room.id.slice(0, 4)}
                              </span>
                            </div>
                          </div>
                          <span className="text-[var(--color-ink-faint)] group-hover:text-[var(--color-leather)] transition-colors text-lg">
                            →
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}

                  {/* Progress */}
                  {rooms.length > 0 && (
                    <div className="mt-5 pt-5 border-t border-[var(--border)]">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs text-[var(--color-ink-faint)] font-medium">Weekly reading</span>
                        <span className="text-xs text-[var(--color-leather)] font-semibold">
                          {rooms.length} sessions
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-[var(--surface)] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[var(--color-leather)] rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(rooms.length * 25, 100)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Create Room */}
                <div className="surface-elevated rounded-2xl p-6">
                  <h3 className="text-sm uppercase tracking-wider text-[var(--color-ink-faint)] font-semibold mb-4">
                    Start a Session
                  </h3>
                  <form onSubmit={handleCreateRoom} className="space-y-4">
                    <input
                      type="text"
                      placeholder="Room name..."
                      className="input-field w-full"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      disabled={isCreating}
                      required
                    />
                    <select
                      className="input-field w-full"
                      value={selectedBookId}
                      onChange={(e) => setSelectedBookId(e.target.value)}
                      disabled={isCreating}
                      required
                    >
                      <option value="">Select a book...</option>
                      {multimedia
                        .filter((item) => item.mimeType === "application/pdf" || item.mimeType.includes("document") || item.mimeType.includes("text"))
                        .map((item) => (
                          <option key={item._id} value={item._id}>
                            {item.title}
                          </option>
                        ))}
                    </select>
                    <button
                      type="submit"
                      className="button-primary w-full py-3"
                      disabled={isCreating || !selectedBookId || !roomName}
                    >
                      {isCreating ? "Initializing..." : "Begin Reading"}
                    </button>
                  </form>
                </div>
              </aside>

              {/* Main Collection Grid */}
              <section className="lg:col-span-3">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-display font-semibold">Collection</h2>
                  <span className="text-sm text-[var(--color-ink-faint)]">
                    {multimedia.length} items
                  </span>
                </div>

                {multimedia.length === 0 ? (
                  <div className="text-center py-20 surface rounded-2xl border-dashed border-2">
                    <div className="text-6xl mb-4 opacity-20">📚</div>
                    <p className="text-xl font-display text-[var(--color-ink-muted)]">
                      Your library awaits its first volume.
                    </p>
                    <p className="text-sm text-[var(--color-ink-faint)] mt-2 max-w-md mx-auto">
                      Upload PDFs from the Control Panel to begin building your collection.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-5">
                    {multimedia.map((item, idx) => (
                      <div
                        key={item._id}
                        className="surface-elevated rounded-2xl p-5 hover:shadow-md transition-all duration-300 group cursor-default"
                      >
                        {/* Book Cover */}
                        <div
                          className="book-spine w-full aspect-[3/4] rounded-xl mb-4 flex items-center justify-center relative overflow-hidden border border-[var(--border)]"
                          style={{ background: getBookCoverColor(idx) }}
                        >
                          {/* Cloth texture lines */}
                          <div className="absolute inset-0 opacity-20"
                            style={{
                              backgroundImage: `repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(255,255,255,0.1) 3px, rgba(255,255,255,0.1) 4px)`
                            }}
                          />
                          {/* Gold spine line */}
                          <div className="absolute left-3 top-4 bottom-4 w-[2px] bg-[var(--color-gold)]/40 rounded-full" />
                          {/* Title on spine */}
                          <div className="absolute inset-0 flex items-center justify-center">
                            <span className="text-white/90 font-display text-2xl font-bold drop-shadow-md">
                              {item.title.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          {/* Corner accent */}
                          <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-[var(--color-gold)]/30 rounded-tr" />
                          <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-[var(--color-gold)]/30 rounded-bl" />
                        </div>

                        <h4 className="font-semibold text-sm truncate group-hover:text-[var(--color-leather)] transition-colors">
                          {item.title}
                        </h4>
                        <div className="flex items-center justify-between mt-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 bg-[var(--surface)] rounded-md text-[var(--color-ink-faint)]">
                            {item.mimeType.split("/")[1] || "doc"}
                          </span>
                          <span className="text-xs text-[var(--color-sage)] font-medium">Ready</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Active Rooms */}
                {rooms.length > 0 && (
                  <div className="mt-10">
                    <h2 className="text-xl font-display font-semibold mb-4">Active Rooms</h2>
                    <div className="space-y-3">
                      {rooms.map((room) => (
                        <Link
                          key={room.id}
                          href={`/rooms/${room.id}`}
                          className="flex items-center justify-between p-5 surface-elevated rounded-2xl hover:border-[var(--color-leather)]/50 transition-all group border border-transparent"
                        >
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-xl flex items-center justify-center text-lg font-bold text-white"
                              style={{ background: getBookCoverColor(rooms.indexOf(room)) }}
                            >
                              {room.name.charAt(0)}
                            </div>
                            <div>
                              <h3 className="font-semibold group-hover:text-[var(--color-leather)] transition-colors">
                                {room.name}
                              </h3>
                              <div className="flex items-center gap-3 mt-1">
                                <span className="flex items-center gap-1 text-xs text-[var(--color-ink-muted)]">
                                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                  {room.participants.length} participant{room.participants.length !== 1 ? "s" : ""}
                                </span>
                                {room.bookId && (
                                  <span className="text-xs text-[var(--color-leather)] font-medium">📖 Active</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            {user?.id === room.ownerId && (
                              <button
                                onClick={(e) => handleDeleteRoom(e, room.id)}
                                className="w-10 h-10 rounded-full bg-[var(--surface)] flex items-center justify-center hover:bg-red-50 hover:text-red-500 transition-colors text-[var(--color-ink-faint)] border border-transparent hover:border-red-200"
                                title="Delete Room"
                              >
                                ×
                              </button>
                            )}
                            <div className="w-10 h-10 rounded-full bg-[var(--surface)] flex items-center justify-center group-hover:bg-[var(--color-leather)] transition-colors">
                              <span className="text-[var(--color-leather)] group-hover:text-white transition-colors">→</span>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </>
        )}

        {/* ── Reading Log Tab ── */}
        {activeTab === "reading-log" && (
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-10">
              <h2 className="text-3xl font-display font-bold mb-3">Reading Log</h2>
              <p className="text-[var(--color-ink-muted)] max-w-lg mx-auto">
                Capture date-stamped reflections as you read. A personal marginalia, always at hand.
              </p>
            </div>

            {/* New Entry */}
            <div className="reading-log-card mb-8 spring-in">
              <h3 className="text-sm uppercase tracking-wider text-[var(--color-ink-faint)] font-semibold mb-4">
                New Reflection
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-4">
                <select
                  className="input-field sm:col-span-2"
                  value={selectedLogBook}
                  onChange={(e) => setSelectedLogBook(e.target.value)}
                >
                  <option value="">Choose a book...</option>
                  {multimedia.map((m) => (
                    <option key={m._id} value={m._id}>{m.title}</option>
                  ))}
                </select>
                <input
                  type="number"
                  className="input-field"
                  placeholder="Page #"
                  min={1}
                  value={selectedLogPage}
                  onChange={(e) => setSelectedLogPage(Number(e.target.value))}
                />
                <button
                  onClick={addReadingLogEntry}
                  disabled={!newReflection.trim() || !selectedLogBook}
                  className="button-primary py-2.5"
                >
                  Record
                </button>
              </div>
              <textarea
                className="input-field w-full min-h-[100px] resize-y"
                placeholder="What struck you about this passage? Jot down a thought..."
                value={newReflection}
                onChange={(e) => setNewReflection(e.target.value)}
              />
            </div>

            {/* Log Entries */}
            {readingLog.length === 0 ? (
              <div className="text-center py-16 surface rounded-2xl border-dashed border-2">
                <div className="text-5xl mb-4 opacity-20">📝</div>
                <p className="text-lg text-[var(--color-ink-muted)] font-display">No reflections yet.</p>
                <p className="text-sm text-[var(--color-ink-faint)] mt-1">Your reading log will fill with insights over time.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {readingLog.map((entry) => (
                  <div key={entry.id} className="reading-log-card spring-in">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h4 className="font-display font-semibold text-[var(--color-leather)]">
                          {entry.bookTitle}
                        </h4>
                        <p className="text-xs text-[var(--color-ink-faint)] mt-0.5">
                          Page {entry.page} · {formatDate(entry.timestamp)}
                        </p>
                      </div>
                      <button
                        onClick={() => deleteReadingLogEntry(entry.id)}
                        className="text-[var(--color-ink-faint)] hover:text-red-500 transition-colors text-sm"
                      >
                        ✕
                      </button>
                    </div>
                    <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed italic border-l-2 border-[var(--color-leather)]/30 pl-4">
                      &ldquo;{entry.reflection}&rdquo;
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Virtual Bookshelf Tab ── */}
        {activeTab === "bookshelf" && (
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-10">
              <h2 className="text-3xl font-display font-bold mb-3">Virtual Bookshelf</h2>
              <p className="text-[var(--color-ink-muted)] max-w-lg mx-auto">
                Your collection, arranged as cloth-bound volumes on a wooden shelf.
              </p>
            </div>

            {multimedia.length === 0 ? (
              <div className="text-center py-20 surface rounded-2xl border-dashed border-2">
                <div className="text-6xl mb-4 opacity-20">🪵</div>
                <p className="text-lg text-[var(--color-ink-muted)] font-display">Empty shelves.</p>
                <p className="text-sm text-[var(--color-ink-faint)] mt-1">Upload books to see them here.</p>
              </div>
            ) : (
              <div className="bookshelf-perspective">
                {/* Shelf surface */}
                <div className="relative">
                  {/* Shelf back */}
                  <div className="rounded-2xl overflow-hidden border border-[var(--border)] bg-gradient-to-b from-[#f5efe6] to-[#ede3d3]">
                    {/* Top shelf */}
                    <div className="p-8 pb-4">
                      <div className="flex flex-wrap gap-6 justify-center">
                        {multimedia.slice(0, Math.ceil(multimedia.length / 2)).map((item, idx) => (
                          <div key={item._id} className="book-3d flex flex-col items-center group cursor-default">
                            <div
                              className="w-14 h-36 rounded-sm relative shadow-md"
                              style={{ background: getBookCoverColor(idx) }}
                            >
                              {/* Spine detail */}
                              <div className="absolute inset-0 opacity-15"
                                style={{ backgroundImage: `repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.1) 2px, rgba(0,0,0,0.1) 3px)` }}
                              />
                              <div className="absolute left-1.5 top-3 bottom-3 w-[1px] bg-[var(--color-gold)]/30" />
                              {/* Title on spine */}
                              <div className="absolute inset-0 flex items-center justify-center px-1">
                                <span className="text-white/90 text-[10px] font-display font-bold rotate-180 whitespace-nowrap"
                                  style={{ writingMode: "vertical-rl" }}
                                >
                                  {item.title.length > 20 ? item.title.slice(0, 20) + "…" : item.title}
                                </span>
                              </div>
                              {/* Top & bottom bands */}
                              <div className="absolute top-2 left-1 right-1 h-[2px] bg-[var(--color-gold)]/20 rounded-full" />
                              <div className="absolute bottom-2 left-1 right-1 h-[2px] bg-[var(--color-gold)]/20 rounded-full" />
                            </div>
                            {/* Shadow underneath */}
                            <div className="w-14 h-1 bg-black/10 rounded-full mt-0.5 blur-[2px]" />
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Shelf plank */}
                    <div className="h-4 bg-gradient-to-b from-[var(--color-wood)] to-[var(--color-leather)] shadow-inner relative">
                      <div className="absolute inset-0 opacity-20 bg-[repeating-linear-gradient(90deg,transparent,transparent 8px,rgba(0,0,0,0.15) 8px,rgba(0,0,0,0.15) 9px)]" />
                    </div>

                    {/* Bottom shelf */}
                    <div className="p-8 pt-4">
                      <div className="flex flex-wrap gap-6 justify-center">
                        {multimedia.slice(Math.ceil(multimedia.length / 2)).map((item, idx) => (
                          <div key={item._id} className="book-3d flex flex-col items-center group cursor-default">
                            <div
                              className="w-14 h-36 rounded-sm relative shadow-md"
                              style={{ background: getBookCoverColor(idx + Math.ceil(multimedia.length / 2)) }}
                            >
                              <div className="absolute inset-0 opacity-15"
                                style={{ backgroundImage: `repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.1) 2px, rgba(0,0,0,0.1) 3px)` }}
                              />
                              <div className="absolute left-1.5 top-3 bottom-3 w-[1px] bg-[var(--color-gold)]/30" />
                              <div className="absolute inset-0 flex items-center justify-center px-1">
                                <span className="text-white/90 text-[10px] font-display font-bold rotate-180 whitespace-nowrap"
                                  style={{ writingMode: "vertical-rl" }}
                                >
                                  {item.title.length > 20 ? item.title.slice(0, 20) + "…" : item.title}
                                </span>
                              </div>
                              <div className="absolute top-2 left-1 right-1 h-[2px] bg-[var(--color-gold)]/20 rounded-full" />
                              <div className="absolute bottom-2 left-1 right-1 h-[2px] bg-[var(--color-gold)]/20 rounded-full" />
                            </div>
                            <div className="w-14 h-1 bg-black/10 rounded-full mt-0.5 blur-[2px]" />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Shelf legs */}
                  <div className="flex justify-between px-8 -mt-1">
                    <div className="w-6 h-8 bg-gradient-to-b from-[var(--color-wood)] to-[var(--color-leather-dark)] rounded-b-md shadow-md" />
                    <div className="w-6 h-8 bg-gradient-to-b from-[var(--color-wood)] to-[var(--color-leather-dark)] rounded-b-md shadow-md" />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
