import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { readAuthConfig, writeAuthConfig } from "@/lib/server/auth-config";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

// Helper functions for user management
async function getUsersDb() {
  const usersPath = path.join(process.cwd(), 'users.json');
  try {
    const data = await fs.readFile(usersPath, 'utf-8');
    return JSON.parse(data);
  } catch {
    // Initialize with main admin user from config
    const config = await readAuthConfig();
    const initialUsers = {
      users: [{
        id: crypto.createHash('md5').update(config.username).digest('hex'),
        username: config.username,
        password: config.password,
        createdAt: new Date().toISOString().split('T')[0],
        isAdmin: true
      }]
    };
    await saveUsersDb(initialUsers);
    return initialUsers;
  }
}

async function saveUsersDb(data: any) {
  const usersPath = path.join(process.cwd(), 'users.json');
  await fs.writeFile(usersPath, JSON.stringify(data, null, 2));
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const usersDb = await getUsersDb();
    
    // Get current user info to determine access level
    const currentUser = usersDb.users.find((user: any) => user.username === session.user?.name);
    const isCurrentUserAdmin = currentUser?.isAdmin || false;

    // Return users without passwords for security
    const safeUsers = usersDb.users.map((user: any) => ({
      id: user.id,
      username: user.username,
      createdAt: user.createdAt,
      isAdmin: user.isAdmin || false
    }));

    return Response.json({ 
      users: safeUsers, 
      currentUserIsAdmin: isCurrentUserAdmin 
    });
  } catch (e: unknown) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const usersDb = await getUsersDb();
    const currentUser = usersDb.users.find((user: any) => user.username === session.user?.name);
    const isCurrentUserAdmin = currentUser?.isAdmin || false;

    const body = await req.json();
    const { action, username, password } = body;

    if (action === "create") {
      // Only admins can create users
      if (!isCurrentUserAdmin) {
        return Response.json({ error: "Unauthorized: Admin access required" }, { status: 403 });
      }

      if (!username || !password) {
        return Response.json({ error: "Username and password required" }, { status: 400 });
      }
      
      // Check if user already exists
      if (usersDb.users.find((user: any) => user.username === username)) {
        return Response.json({ error: "Username already exists" }, { status: 400 });
      }

      // Add new user
      const newUser = {
        id: crypto.createHash('md5').update(username + Date.now()).digest('hex'),
        username,
        password,
        createdAt: new Date().toISOString().split('T')[0],
        isAdmin: false
      };

      usersDb.users.push(newUser);
      await saveUsersDb(usersDb);
      
      return Response.json({ success: true, message: "User created successfully" });
      
    } else if (action === "edit") {
      const { oldUsername } = body;
      if (!oldUsername || !username) {
        return Response.json({ error: "Old username and new username required" }, { status: 400 });
      }

      // Find user to edit
      const userIndex = usersDb.users.findIndex((user: any) => user.username === oldUsername);
      if (userIndex === -1) {
        return Response.json({ error: "User not found" }, { status: 404 });
      }

      const targetUser = usersDb.users[userIndex];

      // Non-admin users can only edit themselves
      if (!isCurrentUserAdmin && oldUsername !== session.user?.name) {
        return Response.json({ error: "Unauthorized: You can only edit your own account" }, { status: 403 });
      }

      // Regular users cannot edit admin accounts
      if (!isCurrentUserAdmin && targetUser.isAdmin) {
        return Response.json({ error: "Unauthorized: Cannot edit admin account" }, { status: 403 });
      }

      // Check if new username already exists (unless it's the same user)
      if (oldUsername !== username && usersDb.users.find((user: any) => user.username === username)) {
        return Response.json({ error: "Username already exists" }, { status: 400 });
      }

      // Update user
      usersDb.users[userIndex].username = username;
      if (password) {
        usersDb.users[userIndex].password = password;
      }

      await saveUsersDb(usersDb);
      
      return Response.json({ success: true, message: "User updated successfully" });
      
    } else if (action === "delete") {
      // Only admins can delete users
      if (!isCurrentUserAdmin) {
        return Response.json({ error: "Unauthorized: Admin access required" }, { status: 403 });
      }

      if (!username) {
        return Response.json({ error: "Username required for deletion" }, { status: 400 });
      }
      
      // Prevent deleting the current user
      if (username === session.user?.name) {
        return Response.json({ error: "Cannot delete your own account" }, { status: 400 });
      }

      // Find and remove user
      const userIndex = usersDb.users.findIndex((user: any) => user.username === username);
      if (userIndex === -1) {
        return Response.json({ error: "User not found" }, { status: 404 });
      }

      // Prevent deleting the last admin
      const isLastAdmin = usersDb.users[userIndex].isAdmin && 
                         usersDb.users.filter((user: any) => user.isAdmin).length === 1;
      if (isLastAdmin) {
        return Response.json({ error: "Cannot delete the last admin user" }, { status: 400 });
      }

      usersDb.users.splice(userIndex, 1);
      await saveUsersDb(usersDb);
      
      return Response.json({ success: true, message: "User deleted successfully" });
      
    } else {
      return Response.json({ error: "Invalid action" }, { status: 400 });
    }
    
  } catch (e: unknown) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
