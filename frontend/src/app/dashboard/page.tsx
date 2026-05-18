"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { roomService, Room } from "@/services/roomService";
import { listMultimedia, MultimediaItem } from "@/services/multimediaService";
import Link from "next/link";

export default function Dashboard() {
  const { user, token, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [multimedia, setMultimedia] = useState<MultimediaItem[]>([]);
  const [roomName, setRoomName] = useState("");
  const [selectedBookId, setSelectedBookId] = useState<string>("");
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (isAuthenticated && token) {
      roomService.getRooms(token)
        .then(setRooms)
        .catch(console.error);
      
      listMultimedia(token)
        .then(setMultimedia)
        .catch(console.error);
    }
  }, [isAuthenticated, token]);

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
        setRooms(rooms.filter(r => r.id !== roomId));
      } catch (error) {
        console.error(error);
        alert("Failed to delete room");
      }
    }
  };

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <p className="animate-pulse">Loading dashboard...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground p-8">
      <div className="max-w-6xl mx-auto">
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center mb-16 gap-6">
          <div>
             <h1 className="text-5xl font-bold tracking-tight mb-3">Welcome, {user?.username}</h1>
             <p className="text-xl text-muted">Explore rooms or create a new session.</p>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-4 bg-surface-elevated px-6 py-3 rounded-full border border-[var(--primary)]/30 shadow-sm">
              <div className="w-12 h-12 rounded-full bg-[var(--primary)] flex items-center justify-center text-primary-foreground font-bold text-xl">
                {user?.username?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div className="flex flex-col">
                <span className="text-lg font-semibold">{user?.username}</span>
                <span className="text-sm text-muted-foreground capitalize">{user?.role}</span>
              </div>
            </div>
            {user?.role === 'owner' && (
              <Link href="/control-panel" className="button-secondary text-lg px-8 py-4">
                Control Panel
              </Link>
            )}
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 mb-12">
          <section className="flex flex-col">
            <h2 className="text-xl font-semibold mb-6">Create a New Room</h2>
            <form onSubmit={handleCreateRoom} className="p-6 surface-elevated rounded-2xl space-y-6 flex-grow">
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Room Name</label>
                <input
                  type="text"
                  placeholder="e.g., Study Session, Book Club..."
                  className="input-field w-full text-lg"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  disabled={isCreating}
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">Select a Book (Required for session)</label>
                <select 
                  className="input-field w-full py-3 text-lg border-2 border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)] focus:ring-offset-2 focus:ring-offset-background transition-all"
                  value={selectedBookId}
                  onChange={(e) => setSelectedBookId(e.target.value)}
                  disabled={isCreating}
                  required
                >
                  <option value="">-- Choose a book from your library --</option>
                  {multimedia
                    .filter(item => item.mimeType === "application/pdf" || item.mimeType.includes("document") || item.mimeType.includes("text"))
                    .map(item => (
                    <option key={item._id} value={item._id}>{item.title}</option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-muted-foreground italic">Your session will revolve around the selected document.</p>
              </div>

              <button
                type="submit"
                className="button-primary w-full py-4 text-lg mt-4 shadow-lg shadow-[var(--primary)]/20 active:scale-[0.98] transition-transform"
                disabled={isCreating || !selectedBookId || !roomName}
              >
                {isCreating ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin"></span>
                    Initializing...
                  </span>
                ) : "Start Reading Session"}
              </button>
            </form>
          </section>

          <section className="flex flex-col">
            <h2 className="text-xl font-semibold mb-6">Active Rooms</h2>
            <div className="flex-grow">
              {rooms.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center py-12 surface rounded-2xl border-dashed border-2 border-border/50">
                  <div className="w-12 h-12 rounded-full bg-surface-elevated flex items-center justify-center mb-4">
                    <span className="text-2xl text-muted-foreground">📭</span>
                  </div>
                  <p className="text-muted-foreground">No active rooms found.</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">Create one to get started.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 max-h-[500px] overflow-y-auto pr-4 custom-scrollbar">
                  {rooms.map((room) => (
                    <Link
                      key={room.id}
                      href={`/rooms/${room.id}`}
                      className="p-6 surface-elevated rounded-3xl hover:border-[var(--primary)] transition-all duration-300 group border-2 border-transparent flex items-center justify-between shadow-sm hover:shadow-md"
                    >
                      <div>
                        <div className="flex items-center gap-4">
                          <h3 className="text-2xl font-medium group-hover:text-[var(--primary)] transition-colors">{room.name}</h3>
                          <span className="text-xs uppercase tracking-wider px-3 py-1 bg-background/50 rounded-full border border-border text-muted-foreground font-semibold">
                            ID: {room.id.slice(0, 4)}
                          </span>
                        </div>
                        <div className="flex items-center gap-6 mt-4">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                            <span className="text-base text-muted-foreground">
                              {room.participants.length} participant{room.participants.length !== 1 ? 's' : ''}
                            </span>
                          </div>
                          {room.bookId && (
                            <div className="flex items-center gap-2">
                              <span className="text-xl text-[var(--primary)]">📖</span>
                              <span className="text-base text-[var(--primary)] font-medium">Session Active</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="w-14 h-14 rounded-full bg-background flex items-center justify-center group-hover:bg-[var(--primary)] transition-colors shadow-sm">
                          <span className="text-2xl text-[var(--primary)] group-hover:text-primary-foreground transition-colors">→</span>
                        </div>
                        {user?.id === room.ownerId && (
                          <button
                            onClick={(e) => handleDeleteRoom(e, room.id)}
                            className="w-14 h-14 rounded-full bg-background flex items-center justify-center hover:bg-destructive hover:text-destructive-foreground transition-colors shadow-sm text-destructive border border-destructive/20"
                            title="Delete Room"
                          >
                            <span className="text-2xl">×</span>
                          </button>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        <section className="mb-16">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-3xl font-bold tracking-tight">Perpustakaan / Library</h2>
            <div className="px-5 py-2 bg-surface-elevated rounded-full border border-[var(--primary)]/30 text-base font-semibold text-[var(--primary)]">
              {multimedia.length} Items Available
            </div>
          </div>
          
          <div className="surface rounded-3xl overflow-hidden border-2 border-border/40 bg-gradient-to-b from-surface to-background/50 shadow-lg">
            {multimedia.length === 0 ? (
              <div className="p-24 text-center">
                <div className="text-6xl mb-6 opacity-20">📚</div>
                <p className="text-2xl font-medium text-muted-foreground">Your library is currently empty.</p>
                <p className="text-lg text-muted-foreground/60 mt-4 max-w-lg mx-auto">
                  Upload PDF or EPUB documents to start reading and creating collaborative rooms.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-border/40">
                {multimedia.map((item) => (
                  <div key={item._id} className="p-8 bg-surface hover:bg-surface-elevated transition-all duration-300 group cursor-default">
                    <div className="w-full aspect-[3/4] bg-background/50 rounded-2xl mb-6 border-2 border-border/50 flex items-center justify-center group-hover:border-[var(--primary)]/50 group-hover:shadow-[0_0_20px_rgba(184,134,11,0.15)] transition-all overflow-hidden relative">
                      <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity z-0" />
                      {item.mimeType.includes('pdf') ? (
                         <span className="text-6xl group-hover:scale-110 transition-transform duration-500 z-10 drop-shadow-md">📄</span>
                      ) : (
                         <span className="text-6xl group-hover:scale-110 transition-transform duration-500 z-10 drop-shadow-md">📕</span>
                      )}
                    </div>
                    <h4 className="text-xl font-bold truncate group-hover:text-[var(--primary)] transition-colors">{item.title}</h4>
                    <div className="flex items-center justify-between mt-4">
                      <span className="text-xs font-bold uppercase tracking-widest px-3 py-1.5 bg-background rounded-md text-[var(--primary)] border border-[var(--primary)]/30">
                        {item.mimeType.split('/')[1]}
                      </span>
                      <span className="text-sm font-medium text-emerald-500/80 italic">Ready</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
