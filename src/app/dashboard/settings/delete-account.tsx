"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function DeleteAccount({ email }: { email: string }) {
  const [open, setOpen] = React.useState(false)
  const [typed, setTyped] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState("")

  async function remove() {
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/user/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmEmail: typed }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Couldn't delete your account.")
      window.location.href = "/"
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete your account.")
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-destructive/40 bg-card p-6">
      <h3 className="text-lg font-semibold">Delete account</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Permanently deletes your account and all your workspaces, chats, images, decisions and saved settings. This
        can&apos;t be undone.
      </p>
      {!open ? (
        <Button variant="outline" size="sm" className="mt-4" onClick={() => setOpen(true)}>
          Delete my account…
        </Button>
      ) : (
        <div className="mt-4 space-y-3">
          <label className="text-sm" htmlFor="confirm-email">
            Type <strong>{email}</strong> to confirm
          </label>
          <Input id="confirm-email" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              onClick={remove}
              disabled={busy || typed.trim().toLowerCase() !== email.toLowerCase()}
            >
              {busy ? "Deleting…" : "Delete everything"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
