"use client";

import { useEffect, useState, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useRouter } from "next/navigation";
import {
  listMultimedia,
  updateMultimediaTitle,
  deleteMultimedia,
  MultimediaItem
} from "@/services/multimediaService";
import { apiRequest } from "@/services/api";
import Link from "next/link";

export default function ControlPanel() {
  const { user, token, isAuthenticated, isLoading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();

  const [multimedia, setMultimedia] = useState<MultimediaItem[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadTitle, setUploadTitle] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [newMemberUsername, setNewMemberUsername] = useState("");
  const [newMemberPassword, setNewMemberPassword] = useState("");
  const [isCreatingMember, setIsCreatingMember] = useState(false);
  const [memberMessage, setMemberMessage] = useState("");
  const [members, setMembers] = useState<{ _id: string; username: string; role: string }[]>([]);
  const [isDeletingMember, setIsDeletingMember] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading) {
      if (!isAuthenticated) {
        router.push("/login");
      } else if (user?.role !== "owner") {
        router.push("/dashboard");
      }
    }
  }, [isAuthenticated, isLoading, user, router]);

  useEffect(() => {
    if (isAuthenticated && token && user?.role === "owner") {
      fetchMultimedia();
      fetchMembers();
    }
  }, [isAuthenticated, token, user]);

  const fetchMultimedia = async () => {
    try {
      const items = await listMultimedia(token!);
      setMultimedia(items);
    } catch (error) {
      console.error("Failed to fetch multimedia:", error);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = fileInputRef.current?.files?.[0];
    if (!file || !uploadTitle || !token) return;

    try {
      setIsUploading(true);

      const formData = new FormData();
      formData.append("file", file);
      formData.append("title", uploadTitle);

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"}/multimedia/upload-proxy`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Upload failed");
      }

      setUploadTitle("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      fetchMultimedia();
    } catch (error: any) {
      console.error("Upload failed:", error);
      alert(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setIsUploading(false);
    }
  };

  const handleUpdateTitle = async (id: string, newTitle: string) => {
    if (!token) return;
    try {
      await updateMultimediaTitle(id, newTitle, token);
      fetchMultimedia();
    } catch (error) {
      console.error("Update failed:", error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token || !confirm("Are you sure you want to delete this item?")) return;
    try {
      await deleteMultimedia(id, token);
      fetchMultimedia();
    } catch (error) {
      console.error("Delete failed:", error);
    }
  };

  const fetchMembers = async () => {
    try {
      const data = await apiRequest<{ _id: string; username: string; role: string }[]>("/auth/users", { token: token! });
      setMembers(data);
    } catch (error) {
      console.error("Failed to fetch members:", error);
    }
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      setIsCreatingMember(true);
      setMemberMessage("");
      await apiRequest("/auth/create-member", {
        method: "POST",
        body: JSON.stringify({ username: newMemberUsername, password: newMemberPassword }),
        token
      });
      setMemberMessage("Member created successfully!");
      setNewMemberUsername("");
      setNewMemberPassword("");
      fetchMembers();
    } catch (error: any) {
      setMemberMessage(error.message || "Failed to create member");
    } finally {
      setIsCreatingMember(false);
    }
  };

  const handleDeleteMember = async (id: string, username: string) => {
    if (!token || !confirm(`Delete member "${username}"?`)) return;
    try {
      setIsDeletingMember(id);
      await apiRequest(`/auth/users/${id}`, { method: "DELETE", token });
      fetchMembers();
    } catch (error) {
      console.error("Failed to delete member:", error);
    } finally {
      setIsDeletingMember(null);
    }
  };

  if (isLoading || !isAuthenticated || user?.role !== "owner") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-parchment)]">
        <p className="animate-pulse text-[var(--color-ink-muted)]">Checking permissions...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-parchment)] text-[var(--color-ink)]">
      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* Header */}
        <header className="flex justify-between items-center mb-12">
          <div>
            <Link href="/dashboard" className="text-[var(--color-leather)] hover:text-[var(--color-leather-dark)] mb-4 inline-block text-sm font-medium transition-colors">
              ← Back to Dashboard
            </Link>
            <h1 className="text-4xl font-display font-bold tracking-tight">Control Panel</h1>
            <p className="text-[var(--color-ink-muted)] mt-1">Manage your library and members.</p>
          </div>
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
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          {/* Library Management */}
          <section className="space-y-8">
            <h2 className="text-2xl font-display font-semibold">Library Management</h2>

            <form onSubmit={handleUpload} className="surface-elevated rounded-2xl p-6 space-y-4">
              <h3 className="text-lg font-display font-medium">Upload New Volume</h3>
              <input
                type="text"
                placeholder="Title of the work..."
                className="input-field w-full"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                required
              />
              <input
                type="file"
                className="block w-full text-sm text-[var(--color-ink-muted)]
                  file:mr-4 file:py-2 file:px-5
                  file:rounded-full file:border-0
                  file:text-sm file:font-semibold
                  file:bg-[var(--color-leather)] file:text-white
                  hover:file:bg-[var(--color-leather-dark)] transition-all"
                ref={fileInputRef}
                required
                accept="application/pdf,audio/mpeg"
              />
              <button
                type="submit"
                className="button-primary w-full"
                disabled={isUploading}
              >
                {isUploading ? "Uploading..." : "Add to Library"}
              </button>
            </form>

            <div className="surface rounded-2xl divide-y divide-[var(--border)] overflow-hidden border border-[var(--border)]">
              {multimedia.length === 0 ? (
                <p className="p-10 text-center text-[var(--color-ink-muted)]">No volumes in the library yet.</p>
              ) : (
                multimedia.map((item) => (
                  <div key={item._id} className="p-4 flex justify-between items-center group hover:bg-[var(--surface)] transition-colors">
                    <div className="flex-grow">
                      <input
                        type="text"
                        defaultValue={item.title}
                        className="bg-transparent border-none focus:ring-0 font-medium w-full text-[var(--color-ink)]"
                        onBlur={(e) => {
                          if (e.target.value !== item.title) {
                            handleUpdateTitle(item._id, e.target.value);
                          }
                        }}
                      />
                      <p className="text-xs text-[var(--color-ink-faint)] mt-1">
                        {item.mimeType} · {(item.size || 0) / 1024 / 1024 > 0.1
                          ? `${((item.size || 0) / 1024 / 1024).toFixed(2)} MB`
                          : `${((item.size || 0) / 1024).toFixed(2)} KB`}
                      </p>
                    </div>
                    <button
                      onClick={() => handleDelete(item._id)}
                      className="text-red-400 hover:text-red-600 p-2 opacity-0 group-hover:opacity-100 transition-opacity text-sm font-medium"
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Member Management */}
          <section className="space-y-8">
            <h2 className="text-2xl font-display font-semibold">Member Management</h2>

            <form onSubmit={handleCreateMember} className="surface-elevated rounded-2xl p-6 space-y-4">
              <h3 className="text-lg font-display font-medium">Invite a Reader</h3>
              {memberMessage && (
                <p
                  className={`text-sm font-medium ${
                    memberMessage.toLowerCase().includes("success")
                      ? "text-emerald-600 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2"
                      : "text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-2"
                  }`}
                >
                  {memberMessage}
                </p>
              )}
              <input
                type="text"
                placeholder="Username"
                className="input-field w-full"
                value={newMemberUsername}
                onChange={(e) => setNewMemberUsername(e.target.value)}
                required
              />
              <input
                type="password"
                placeholder="Password"
                className="input-field w-full"
                value={newMemberPassword}
                onChange={(e) => setNewMemberPassword(e.target.value)}
                required
              />
              <button
                type="submit"
                className="button-primary w-full"
                disabled={isCreatingMember}
              >
                {isCreatingMember ? "Creating..." : "Add Member"}
              </button>
            </form>

            <div className="surface rounded-2xl divide-y divide-[var(--border)] overflow-hidden border border-[var(--border)]">
              {members.length === 0 ? (
                <p className="p-10 text-center text-[var(--color-ink-muted)]">No members yet.</p>
              ) : (
                members.map((member) => (
                  <div
                    key={member._id}
                    className="p-4 flex justify-between items-center group hover:bg-[var(--surface)] transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-[var(--color-leather)]/15 flex items-center justify-center text-xs font-bold text-[var(--color-leather)] font-display">
                        {member.username.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-medium text-sm">{member.username}</p>
                        <p className="text-xs text-[var(--color-ink-faint)] capitalize">{member.role}</p>
                      </div>
                    </div>
                    {member.role !== "owner" && (
                      <button
                        onClick={() => handleDeleteMember(member._id, member.username)}
                        disabled={isDeletingMember === member._id}
                        className="text-red-400 hover:text-red-600 p-2 opacity-0 group-hover:opacity-100 transition-opacity text-sm font-medium disabled:opacity-50"
                      >
                        {isDeletingMember === member._id ? "Removing..." : "Remove"}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
