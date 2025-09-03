"use client";

import React from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "sonner";
import { Loader2, UserPlus, Trash2, Shield } from "lucide-react";

type User = {
  id: string;
  username: string;
  createdAt: string;
  isAdmin?: boolean;
};

export default function UserManagementPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [users, setUsers] = React.useState<User[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [isCurrentUserAdmin, setIsCurrentUserAdmin] = React.useState(false);
  const [newUsername, setNewUsername] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [adding, setAdding] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<any>(null);
  const [editUsername, setEditUsername] = React.useState("");
  const [editPassword, setEditPassword] = React.useState("");

  // Redirect to login if not authenticated
  React.useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
    }
  }, [status, router]);

  // Load users
  React.useEffect(() => {
    if (session) {
      loadUsers();
    }
  }, [session]);

  const loadUsers = async () => {
    try {
      const response = await fetch("/api/admin/users");
      const data = await response.json();

      if (response.ok) {
        setUsers(data.users);
        setIsCurrentUserAdmin(data.currentUserIsAdmin);
      } else {
        toast.error(data.error || "Failed to load users");
      }
    } catch (e) {
      toast.error("Error loading users");
    } finally {
      setLoading(false);
    }
  };

  const addUser = async () => {
    if (!newUsername.trim() || !newPassword.trim()) {
      toast.warning("Username and password are required");
      return;
    }
    
    setAdding(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          username: newUsername.trim(),
          password: newPassword
        })
      });
      
      const data = await res.json();
      if (res.ok) {
        toast.success("User created successfully");
        setNewUsername("");
        setNewPassword("");
        loadUsers();
      } else {
        toast.error(data.error || "Failed to create user");
      }
    } catch (e) {
      toast.error("Error creating user");
    } finally {
      setAdding(false);
    }
  };

  const deleteUser = async (username: string) => {
    if (username === session?.user?.name) {
      toast.error("Cannot delete your own account");
      return;
    }
    
    if (!confirm(`Are you sure you want to delete user "${username}"?`)) {
      return;
    }
    
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", username }),
      });

      const result = await response.json();

      if (response.ok) {
        toast.success("User deleted successfully");
        loadUsers();
      } else {
        toast.error(result.error || "Failed to delete user");
      }
    } catch (e) {
      toast.error("Error deleting user");
    }
  };

  const startEditUser = (user: User) => {
    setEditingUser(user);
    setEditUsername(user.username);
    setEditPassword("");
  };

  const cancelEdit = () => {
    setEditingUser(null);
    setEditUsername("");
    setEditPassword("");
  };

  const saveEditUser = async () => {
    if (!editingUser || !editUsername.trim()) return;

    try {
      setAdding(true);
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          action: "edit", 
          oldUsername: editingUser.username,
          username: editUsername,
          password: editPassword || undefined
        }),
      });

      const result = await response.json();

      if (response.ok) {
        toast.success("User updated successfully");
        cancelEdit();
        loadUsers();
      } else {
        toast.error(result.error || "Failed to update user");
      }
    } catch (e) {
      toast.error("Error updating user");
    } finally {
      setAdding(false);
    }
  };

  // Show loading while checking authentication
  if (status === "loading" || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="nb-section bg-[var(--nb-cyan)] p-6">
          <div className="flex items-center gap-3">
            <div className="animate-spin w-8 h-8 border-4 border-foreground border-t-transparent rounded-full" />
            <span className="nb-text text-lg">Loading users...</span>
          </div>
        </div>
      </div>
    );
  }

  // Show nothing if not authenticated (will redirect)
  if (!session) {
    return null;
  }

  return (
    <div className="nb-container">
      {/* Neobrutalism header */}
      <div className="nb-section p-6 bg-[var(--nb-purple)]">
        <div className="flex items-center gap-4">
          <div className="nb-chip bg-[var(--nb-yellow)]">
            {isCurrentUserAdmin ? (
              <>
                <Shield className="w-6 h-6" />
                <span className="nb-text text-xl font-bold">Admin Panel</span>
              </>
            ) : (
              <>
                <span className="w-6 h-6">👤</span>
                <span className="nb-text text-xl font-bold">My Profile</span>
              </>
            )}
          </div>
          <div className="nb-chip bg-[var(--nb-lime)]">
            <UserPlus className="w-5 h-5" />
            <span className="nb-text">{users.length} Users</span>
          </div>
        </div>
        <h1 className="nb-text text-3xl mt-4">
          {isCurrentUserAdmin ? "👥 User Management" : "👤 User Profile"}
        </h1>
        <p className="nb-text opacity-80">
          {isCurrentUserAdmin 
            ? "Add and manage system users" 
            : "View and edit your profile"}
        </p>
      </div>

      {/* Add New User - Only for Admins */}
      {isCurrentUserAdmin && (
        <div className="nb-section p-6 bg-[var(--nb-cyan)] mb-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="nb-chip bg-[var(--nb-pink)]">
              <UserPlus className="h-5 w-5" />
              <span className="nb-text font-bold">Add New User</span>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="nb-text block mb-2">👤 Username</label>
              <input
                className="nb-input w-full"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="Enter username"
              />
            </div>
            <div>
              <label className="nb-text block mb-2">🔑 Password</label>
              <input
                className="nb-input w-full"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter password"
              />
            </div>
            <div className="flex flex-col justify-end">
              <button 
                onClick={addUser} 
                disabled={adding || !newUsername.trim() || !newPassword.trim()}
                className={`nb-btn nb-hover-pop w-full font-bold ${
                  adding || !newUsername.trim() || !newPassword.trim()
                    ? "bg-gray-400 cursor-not-allowed" 
                    : "bg-[var(--nb-lime)] hover:bg-[var(--nb-lime)]/80"
                }`}
              >
                {adding ? (
                  <div className="flex items-center gap-2">
                    <div className="animate-spin w-4 h-4 border-2 border-foreground border-t-transparent rounded-full" />
                    <span>Adding...</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4" />
                    <span>Add User</span>
                  </div>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Users List - Neobrutalism Style */}
      <div className="nb-section p-6 bg-[var(--nb-yellow)]">
        <div className="flex items-center gap-3 mb-6">
          <div className="nb-chip bg-[var(--nb-purple)]">
            <Shield className="h-5 w-5 text-foreground" />
            <span className="nb-text font-bold text-foreground">Existing Users</span>
          </div>
          {users.length > 0 && (
            <div className="nb-chip bg-[var(--nb-lime)]">
              <span className="nb-text font-bold">{users.length} Total</span>
            </div>
          )}
        </div>

        {users.length === 0 ? (
          <div className="nb-section p-8 bg-[var(--nb-red)]/20 text-center">
            <div className="nb-chip bg-[var(--nb-red)] mb-4 inline-flex">
              <span className="nb-text">⚠️ No Users Found</span>
            </div>
            <p className="nb-text">Add your first user above to get started!</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {users
              .filter(user => isCurrentUserAdmin || user.username === session?.user?.name)
              .map((user) => (
              <div key={user.id} className="nb-section p-4 bg-card">
                {editingUser?.id === user.id ? (
                  // Edit form
                  <div className="space-y-4">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="nb-chip bg-[var(--nb-purple)]">
                        <span className="nb-text font-bold text-foreground">✏️ Editing User</span>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="nb-text block mb-2">👤 Username</label>
                        <input
                          className="nb-input w-full"
                          value={editUsername}
                          onChange={(e) => setEditUsername(e.target.value)}
                          placeholder="Enter username"
                        />
                      </div>
                      <div>
                        <label className="nb-text block mb-2">🔑 New Password (optional)</label>
                        <input
                          className="nb-input w-full"
                          type="password"
                          value={editPassword}
                          onChange={(e) => setEditPassword(e.target.value)}
                          placeholder="Leave empty to keep current"
                        />
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2 pt-2">
                      <button
                        onClick={saveEditUser}
                        disabled={adding || !editUsername.trim()}
                        className={`nb-btn nb-hover-pop font-bold ${
                          adding || !editUsername.trim()
                            ? "bg-gray-400 cursor-not-allowed" 
                            : "bg-[var(--nb-lime)] hover:bg-[var(--nb-lime)]/80"
                        }`}
                      >
                        {adding ? (
                          <div className="flex items-center gap-2">
                            <div className="animate-spin w-4 h-4 border-2 border-foreground border-t-transparent rounded-full" />
                            <span>Saving...</span>
                          </div>
                        ) : (
                          <span>💾 Save Changes</span>
                        )}
                      </button>
                      <button
                        onClick={cancelEdit}
                        className="nb-btn nb-hover-pop bg-[var(--nb-yellow)] font-bold"
                      >
                        <span>❌ Cancel</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  // Display mode
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="nb-chip bg-[var(--nb-cyan)]">
                        <span className="nb-text font-bold">👤 {user.username}</span>
                        {user.username === session?.user?.name && (
                          <span className="nb-badge bg-[var(--nb-pink)] ml-2">YOU</span>
                        )}
                      </div>
                      
                      <div className={`nb-chip ${user.isAdmin ? 'bg-[var(--nb-lime)]' : 'bg-gray-200'}`}>
                        {user.isAdmin ? (
                          <div className="flex items-center gap-1">
                            <Shield className="h-4 w-4" />
                            <span className="nb-text font-bold">Admin</span>
                          </div>
                        ) : (
                          <span className="nb-text">User</span>
                        )}
                      </div>
                      
                      <div className="nb-chip bg-[var(--nb-yellow)]">
                        <span className="nb-text text-sm">📅 {user.createdAt}</span>
                      </div>
                    </div>
                  
                    <div className="flex items-center gap-2">
                      {/* Only allow editing own account or if admin */}
                      {(user.username === session?.user?.name || isCurrentUserAdmin) && (
                        <button
                          onClick={() => startEditUser(user)}
                          className="nb-btn nb-hover-pop bg-[var(--nb-cyan)] font-bold"
                        >
                          <span>✏️ Edit</span>
                        </button>
                      )}
                      {/* Only admins can delete, and not their own account */}
                      {isCurrentUserAdmin && user.username !== session?.user?.name && (
                        <button
                          onClick={() => deleteUser(user.username)}
                          className="nb-btn nb-hover-pop bg-[var(--nb-red)] text-foreground font-bold"
                        >
                          <Trash2 className="h-4 w-4 mr-1" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
