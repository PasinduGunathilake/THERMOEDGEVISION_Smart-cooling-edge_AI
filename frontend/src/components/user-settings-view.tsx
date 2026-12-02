"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Pencil,
  ThumbsUp,
  Trash2,
  UserPlus,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  createUserAccount,
  deleteUserAccount,
  fetchUsers,
  updateUserAccount,
  type ManagedUser,
} from "@/lib/api";

type SuccessModalKind = "added" | "updated" | "removed" | null;

export function UserSettingsView() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    if (!authLoading && user && !isAdmin) {
      router.replace("/");
    }
  }, [authLoading, user, isAdmin, router]);

  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [dbConnected, setDbConnected] = useState<boolean>(false);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState<boolean>(true);

  // Register New User form state
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"operator" | "admin">("operator");
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Update User modal state
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState<"operator" | "admin">("operator");
  const [editPassword, setEditPassword] = useState("");
  const [isUpdatingUser, setIsUpdatingUser] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete Disclaimer modal state
  const [deletingUser, setDeletingUser] = useState<ManagedUser | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Success confirmation modal state
  const [successModal, setSuccessModal] = useState<SuccessModalKind>(null);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setIsLoadingUsers(true);
    try {
      const res = await fetchUsers();
      if (res.success && Array.isArray(res.users)) {
        setUsers(res.users);
        setDbConnected(Boolean(res.db_connected));
      }
      setIsOnline(true);
    } catch {
      setIsOnline(false);
    } finally {
      setIsLoadingUsers(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void loadUsers();
    }
  }, [isAdmin, loadUsers]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setIsCreatingUser(true);
    try {
      const res = await createUserAccount({
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
      });
      if (res.success && res.user) {
        setUsers((prev) => [res.user!, ...prev]);
        setNewName("");
        setNewEmail("");
        setNewPassword("");
        setNewRole("operator");
        setSuccessModal("added");
      } else {
        setFormError(res.error || "Failed to add user.");
      }
    } catch {
      setFormError("Failed to reach Flask backend.");
    } finally {
      setIsCreatingUser(false);
    }
  }

  function openEditModal(target: ManagedUser) {
    setEditingUser(target);
    setEditName(target.name);
    setEditEmail(target.email);
    setEditRole(target.role === "admin" ? "admin" : "operator");
    setEditPassword("");
    setEditError(null);
  }

  async function handleUpdateUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);
    setIsUpdatingUser(true);
    try {
      const payload: {
        name: string;
        email: string;
        role: "admin" | "operator";
        password?: string;
      } = {
        name: editName.trim(),
        email: editEmail.trim(),
        role: editRole,
      };
      if (editPassword.trim().length > 0) {
        payload.password = editPassword;
      }
      const res = await updateUserAccount(editingUser.id, payload);
      if (res.success && res.user) {
        setUsers((prev) =>
          prev.map((item) => (item.id === res.user!.id ? res.user! : item))
        );
        setEditingUser(null);
        setSuccessModal("updated");
      } else {
        setEditError(res.error || "Failed to update user.");
      }
    } catch {
      setEditError("Failed to reach Flask backend.");
    } finally {
      setIsUpdatingUser(false);
    }
  }

  function openDeleteModal(target: ManagedUser) {
    setDeletingUser(target);
    setDeleteError(null);
  }

  async function handleConfirmDelete() {
    if (!deletingUser) return;
    setDeleteError(null);
    setIsDeletingUser(true);
    try {
      const res = await deleteUserAccount(deletingUser.id);
      if (res.success) {
        setUsers((prev) => prev.filter((item) => item.id !== deletingUser.id));
        setDeletingUser(null);
        setSuccessModal("removed");
      } else {
        setDeleteError(res.error || "Failed to remove user.");
      }
    } catch {
      setDeleteError("Failed to reach Flask backend.");
    } finally {
      setIsDeletingUser(false);
    }
  }

  if (authLoading || !isAdmin) {
    return (
      <AppShell breadcrumb="User settings" isOnline={isOnline}>
        <div className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground">
          Checking administrator permissions...
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb="User settings" isOnline={isOnline}>
      <div className="flex flex-col gap-3 p-4 lg:px-6 lg:py-4">
        {/* Page Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              User Settings
            </h1>
            <p className="text-xs text-muted-foreground">
              Provision workspace accounts for operators and administrators.
            </p>
          </div>
          <Badge
            variant={dbConnected ? "secondary" : "destructive"}
            className={
              dbConnected
                ? "bg-secondary text-secondary-foreground px-3 py-1"
                : "px-3 py-1"
            }
          >
            {dbConnected ? "MongoDB connected" : "MongoDB standby"}
          </Badge>
        </header>

        {/* Main Card */}
        <Card size="sm" className="[--card-spacing:--spacing(4)]">
          <CardContent className="flex flex-col gap-5">
            {/* Register New User */}
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-bold text-foreground">
                Register New User
              </h2>

              <form
                onSubmit={handleCreateUser}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end"
              >
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Full Name
                  </label>
                  <Input
                    required
                    placeholder="Enter user name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Email Address
                  </label>
                  <Input
                    type="email"
                    required
                    placeholder="Enter user email address"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Password
                  </label>
                  <Input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Enter minimum 6 chars password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Role
                  </label>
                  <Select
                    value={newRole}
                    onValueChange={(val) => {
                      if (val === "admin" || val === "operator") setNewRole(val);
                    }}
                  >
                    <SelectTrigger size="sm" className="w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="operator">Operator</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isCreatingUser}
                  className="h-8"
                >
                  <UserPlus data-icon="inline-start" />
                  {isCreatingUser ? "Adding..." : "Add User"}
                </Button>
              </form>

              {formError && (
                <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-destructive">
                  {formError}
                </p>
              )}
            </section>

            {/* Registered User Details Table */}
            <section className="flex flex-col gap-2.5">
              <h2 className="text-sm font-bold text-foreground">
                Registered User Details
              </h2>

              <div className="rounded-lg border border-border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/60 hover:bg-muted/60">
                      <TableHead className="text-xs font-semibold">Name</TableHead>
                      <TableHead className="text-xs font-semibold">Email</TableHead>
                      <TableHead className="text-xs font-semibold">Role</TableHead>
                      <TableHead className="text-xs font-semibold">Created</TableHead>
                      <TableHead className="text-xs font-semibold text-right">
                        Action
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoadingUsers ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="py-6 text-center text-xs text-muted-foreground"
                        >
                          Loading registered users...
                        </TableCell>
                      </TableRow>
                    ) : users.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="py-6 text-center text-xs text-muted-foreground"
                        >
                          No registered users found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      users.map((u) => (
                        <TableRow key={u.id}>
                          <TableCell className="text-xs font-medium text-foreground">
                            {u.name}
                          </TableCell>
                          <TableCell className="text-xs font-mono text-muted-foreground">
                            {u.email}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={u.role === "admin" ? "default" : "secondary"}
                              className="capitalize text-[10px]"
                            >
                              {u.role}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-[11px] text-muted-foreground font-mono">
                            {u.created_at || "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => openEditModal(u)}
                                className="border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100 hover:text-amber-900"
                              >
                                <Pencil data-icon="inline-start" />
                                Update
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={u.id === user?.id}
                                onClick={() => openDeleteModal(u)}
                                className="border-rose-200 bg-rose-50/60 text-destructive hover:bg-rose-100 hover:text-destructive"
                              >
                                <Trash2 data-icon="inline-start" />
                                Remove
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </section>
          </CardContent>

          <CardFooter className="bg-transparent py-2 text-[11px] text-muted-foreground">
            System Admin can only update these details.
          </CardFooter>
        </Card>
      </div>

      {/* Edit User Modal */}
      <Dialog
        open={editingUser !== null}
        onOpenChange={(open) => {
          if (!open) setEditingUser(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">
              Update User Details
            </DialogTitle>
            <DialogDescription className="text-xs">
              Modify account information for {editingUser?.name}. Leave password
              blank to keep the existing password.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUpdateUser} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium text-muted-foreground">
                Full Name
              </label>
              <Input
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium text-muted-foreground">
                Email Address
              </label>
              <Input
                type="email"
                required
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium text-muted-foreground">
                Role
              </label>
              <Select
                value={editRole}
                onValueChange={(val) => {
                  if (val === "admin" || val === "operator") setEditRole(val);
                }}
                disabled={editingUser?.id === user?.id}
              >
                <SelectTrigger size="sm" className="w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="operator">Operator</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium text-muted-foreground">
                New Password (Optional, min 6 chars)
              </label>
              <Input
                type="password"
                minLength={6}
                placeholder="Leave blank to keep current password"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            {editError && (
              <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-destructive">
                {editError}
              </p>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingUser(null)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isUpdatingUser}>
                {isUpdatingUser ? "Updating..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete User Disclaimer Modal */}
      <Dialog
        open={deletingUser !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingUser(null);
        }}
      >
        <DialogContent className="sm:max-w-md text-center">
          <DialogHeader className="items-center text-center gap-2">
            <div className="flex size-12 items-center justify-center rounded-full bg-rose-50 text-destructive">
              <AlertTriangle className="size-6" />
            </div>
            <DialogTitle className="text-xl font-bold">
              Delete User Account?
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-foreground">
                {deletingUser?.name}
              </span>{" "}
              ({deletingUser?.email})?
              <br />
              This action will permanently revoke their access to the system and
              cannot be undone.
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-destructive">
              {deleteError}
            </p>
          )}

          <DialogFooter className="sm:justify-center gap-2 pt-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setDeletingUser(null)}
              disabled={isDeletingUser}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleConfirmDelete}
              disabled={isDeletingUser}
            >
              {isDeletingUser ? "Deleting..." : "Delete Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Success Confirmation Modal (Added / Updated / Removed) */}
      <Dialog
        open={successModal !== null}
        onOpenChange={(open) => {
          if (!open) setSuccessModal(null);
        }}
      >
        <DialogContent className="sm:max-w-md text-center">
          <DialogHeader className="items-center text-center gap-2">
            <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ThumbsUp className="size-6" />
            </div>
            <DialogTitle className="text-xl font-bold">
              {successModal === "added"
                ? "New User Added Successfully!"
                : successModal === "updated"
                  ? "User Details Updated Successfully!"
                  : "User Removed!"}
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              {successModal === "added" ? (
                <>
                  The new user account has been created and assigned system
                  access.
                  <br />
                  <span className="font-semibold text-foreground">
                    Save / Remember Credential Details.
                  </span>
                </>
              ) : successModal === "updated" ? (
                <>
                  User account information updated.
                  <br />
                  <span className="font-semibold text-foreground">
                    Save / Remember Credential Details.
                  </span>
                </>
              ) : (
                "The user account has been permanently removed from the system."
              )}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="sm:justify-center pt-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setSuccessModal(null)}
              className="min-w-28"
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
