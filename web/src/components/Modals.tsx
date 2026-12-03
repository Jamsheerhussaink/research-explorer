import { useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { downloadBlob } from "@/lib/research";
import type { ResearchItem, UserState } from "@/lib/types";

interface AddModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaveItem: (item: ResearchItem) => void;
}

export function AddItemDialog({ open, onOpenChange, onSaveItem }: AddModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [kind, setKind] = useState("paper");
  const [date, setDate] = useState(today);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [authors, setAuthors] = useState("");
  const [venue, setVenue] = useState("");
  const [code, setCode] = useState("");
  const [tags, setTags] = useState("");
  const [abstract, setAbstract] = useState("");
  const [jsonSnippet, setJsonSnippet] = useState("");
  const [copied, setCopied] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !url.trim()) return;
    const tagList = tags.split(",").map((s) => s.trim()).filter(Boolean);
    const entry: ResearchItem = {
      id: `manual:${Date.now()}`,
      kind,
      title: title.trim(),
      authors: authors.split(",").map((s) => s.trim()).filter(Boolean),
      abstract: abstract.trim(),
      published: date || today,
      updated: date || today,
      added_at: today,
      url: url.trim(),
      code: code.trim(),
      venue: venue.trim(),
      manual_tags: tagList,
      tags: tagList,
      source: "manual",
      sources: ["Manual"],
    };
    onSaveItem(entry);
    setJsonSnippet(JSON.stringify(entry, null, 2));
    setTitle("");
    setUrl("");
    setAuthors("");
    setVenue("");
    setCode("");
    setTags("");
    setAbstract("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add research item</DialogTitle>
          <DialogDescription>
            Saves immediately in your browser and generates a JSON snippet for{" "}
            <code className="hb-mono text-hb-ink">data/manual_items.json</code>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-hb-dim hb-mono-half">Kind</label>
              <Select value={kind} onValueChange={setKind}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="paper">Paper</SelectItem>
                  <SelectItem value="book">Book / Textbook</SelectItem>
                  <SelectItem value="blog">Blog / Article</SelectItem>
                  <SelectItem value="repo">GitHub Repo</SelectItem>
                  <SelectItem value="video">Talk / Video</SelectItem>
                  <SelectItem value="resource">Docs / Resource</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-hb-dim hb-mono-half">Date</label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] text-hb-dim hb-mono-half">Title *</label>
            <Input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Physical Intelligence π0.5 Blog / Notes" />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] text-hb-dim hb-mono-half">Primary URL *</label>
            <Input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-hb-dim hb-mono-half">Authors (comma-separated)</label>
              <Input value={authors} onChange={(e) => setAuthors(e.target.value)} placeholder="Author A, Author B" />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-hb-dim hb-mono-half">Venue / Source</label>
              <Input value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="CoRL 2026, RSS, Blog…" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-hb-dim hb-mono-half">Code URL (optional)</label>
              <Input type="url" value={code} onChange={(e) => setCode(e.target.value)} placeholder="https://github.com/..." />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-hb-dim hb-mono-half">Tags (comma-separated)</label>
              <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="VLA, Flow Matching, Sim2Real" />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] text-hb-dim hb-mono-half">Summary / Abstract</label>
            <Textarea value={abstract} onChange={(e) => setAbstract(e.target.value)} placeholder="Key idea, summary, or why you saved this…" />
          </div>

          <div className="pt-1">
            <Button type="submit">Save to Explorer</Button>
          </div>
        </form>

        {jsonSnippet && (
          <figure className="overflow-hidden rounded-[8px] border border-hb-line bg-hb-inset">
            <figcaption className="flex h-[32px] items-center justify-between border-b border-hb-line bg-hb-raise px-3 text-[11px] uppercase tracking-[0.08em] hb-mono-half">
              <span className="inline-flex items-center gap-2">
                <span className="h-[5px] w-[5px] rounded-full bg-hb-hot" />
                <span className="text-hb-ink">data/manual_items.json</span>
              </span>
              <button
                type="button"
                className="text-hb-dim hover:text-hb-hot"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(jsonSnippet);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  } catch {}
                }}
              >
                {copied ? "COPIED" : "COPY"}
              </button>
            </figcaption>
            <pre className="p-3 text-[11px] text-[#e2e2e8] whitespace-pre-wrap overflow-x-auto hb-mono">{jsonSnippet}</pre>
          </figure>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface BackupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userState: UserState;
  onExportMd: () => void;
  onImportBackup: (parsed: Partial<UserState>) => void;
  onResetState: () => void;
}

export function BackupDialog({
  open,
  onOpenChange,
  userState,
  onExportMd,
  onImportBackup,
  onResetState,
}: BackupModalProps) {
  const [feedback, setFeedback] = useState("");

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      onImportBackup(parsed);
      setFeedback("Backup imported and merged successfully.");
    } catch {
      setFeedback("Invalid backup JSON file.");
    }
    e.target.value = "";
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Study state backup &amp; export</DialogTitle>
          <DialogDescription>
            Reading statuses, stars, collections, study notes, and browser-added items persist locally in{" "}
            <code className="hb-mono text-hb-ink">localStorage</code>.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              downloadBlob("research_radar_backup.json", JSON.stringify(userState, null, 2), "application/json");
              setFeedback("Backup JSON downloaded.");
            }}
          >
            Download Backup (.json)
          </Button>
          <Button variant="secondary" onClick={onExportMd}>
            Study Digest (.md)
          </Button>
          <label className="inline-flex h-8 items-center justify-center rounded-[7px] bg-hb-raise px-3.5 text-[13px] text-hb-ink cursor-pointer hover:bg-hb-line transition-colors">
            Import Backup (.json)
            <input type="file" accept=".json,application/json" onChange={handleImport} className="hidden" />
          </label>
        </div>

        {feedback && <p className="text-[12px] text-hb-hot hb-mono-half">{feedback}</p>}
        <Separator className="bg-hb-line" />
        <div>
          <Button
            variant="ghost"
            size="sm"
            className="text-hb-red hover:text-hb-red hover:bg-hb-raise"
            onClick={() => {
              if (!window.confirm("Clear all local study notes, stars, statuses, and custom browser items?")) return;
              onResetState();
              setFeedback("Local study state cleared.");
            }}
          >
            Clear local notes &amp; statuses
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
