import { Fragment, useState } from "react";
import { Check, Copy, ExternalLink, FileText, Star, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatDisplayTitle, makeBibtex, safeUrl } from "@/lib/research";
import type { ReadingStatus, ResearchItem, UserItemMeta } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PaperCardProps {
  item: ResearchItem;
  indexNumber: number;
  userMeta: UserItemMeta;
  collections: string[];
  highlightTerms: string[];
  isExpanded: boolean;
  onToggleExpand: () => void;
  onUpdateMeta: (patch: Partial<UserItemMeta>) => void;
  onToggleCollection: (name: string) => void;
  onFilterAuthor: (author: string) => void;
  onFilterTopic: (topic: string) => void;
  onToggleTag: (tag: string) => void;
  onDeleteCustom?: () => void;
}

function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>;
  const escaped = terms
    .filter((t) => t.length >= 2)
    .sort((a, b) => b.length - a.length)
    .slice(0, 18)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!escaped.length) return <>{text}</>;
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(re);
  return (
    <>
      {parts.map((part, idx) =>
        idx % 2 === 1 ? <mark key={idx}>{part}</mark> : <Fragment key={idx}>{part}</Fragment>
      )}
    </>
  );
}

export function PaperCard({
  item,
  indexNumber,
  userMeta,
  collections,
  highlightTerms,
  isExpanded,
  onToggleExpand,
  onUpdateMeta,
  onToggleCollection,
  onFilterAuthor,
  onFilterTopic,
  onToggleTag,
  onDeleteCustom,
}: PaperCardProps) {
  const [showAllAuthors, setShowAllAuthors] = useState(false);
  const [copiedBib, setCopiedBib] = useState(false);
  const [noteStatus, setNoteStatus] = useState<string>(userMeta.notes.trim() ? "Saved locally" : "Auto-saves on typing");

  const domains = item.domains?.length ? item.domains : ["AI and ML"];
  const allAuthors = item.authors || [];
  const shownAuthors = showAllAuthors || allAuthors.length <= 10 ? allAuthors : allAuthors.slice(0, 8);
  const hasNotes = Boolean(userMeta.notes.trim());

  const shortVenue = item.venue && item.venue.length <= 36 ? item.venue : "";
  const sourceStr = (item.sources || []).filter((s) => s !== "Conference / Index").join(", ");
  const labLabel = item.labs?.length ? item.labs.slice(0, 2).join(", ") : "";
  const regionLabel = !labLabel && item.regions?.length ? item.regions[0] : "";
  const metaParts = [
    labLabel || regionLabel,
    shortVenue,
    item.published || item.added_at || "",
    sourceStr,
    item.citations ? `${Number(item.citations).toLocaleString()} cites` : "",
    item.upvotes ? `▲ ${item.upvotes}` : "",
    item.stars ? `★ ${Number(item.stars).toLocaleString()}` : "",
  ].filter(Boolean);

  const visibleTopics = (item.topics || []).filter((t) => !t.endsWith("General")).slice(0, 2);
  const visibleTags = (item.tags || []).slice(0, 3);

  const mainUrl = safeUrl(item.url);
  const pdfUrl = safeUrl(item.pdf);
  const projUrl = safeUrl(item.project);
  const codeUrl = safeUrl(item.code);
  const hfUrl = safeUrl(item.hf_url);

  const handleCopyBibtex = async () => {
    const bib = makeBibtex(item);
    try {
      await navigator.clipboard.writeText(bib);
      setCopiedBib(true);
      setTimeout(() => setCopiedBib(false), 1500);
    } catch {
      window.prompt("Copy BibTeX:", bib);
    }
  };

  return (
    <Card className="px-4 py-3.5 sm:px-5 sm:py-4 transition-colors hover:border-foreground/25">
      <div className="flex gap-3.5">
        <div className="hidden sm:block w-7 shrink-0 pt-0.5 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
          {String(indexNumber).padStart(3, "0")}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          {/* TOP ROW: DOMAIN CATEGORIES + QUIET METADATA + STAR/STATUS */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {domains.map((d, idx) => (
                <Badge key={d} variant={idx === 0 ? "default" : "muted"}>
                  {d}
                </Badge>
              ))}
              {item._isNew && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary ml-0.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" /> New
                </span>
              )}
              {metaParts.length > 0 && (
                <span className="text-xs text-muted-foreground ml-1">{metaParts.join(" · ")}</span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="icon"
                className={cn("h-7 w-7", userMeta.starred ? "text-primary" : "text-muted-foreground")}
                title="Star / Prioritize"
                aria-label="Star item"
                onClick={() => onUpdateMeta({ starred: !userMeta.starred })}
              >
                <Star className={cn("h-3.5 w-3.5", userMeta.starred && "fill-current")} />
              </Button>

              <Select
                value={userMeta.status || "inbox"}
                onValueChange={(val) => onUpdateMeta({ status: (val === "inbox" ? "" : val) as ReadingStatus })}
              >
                <SelectTrigger
                  className={cn(
                    "h-7 w-[108px] text-[11.5px]",
                    userMeta.status ? "border-primary/40 text-primary font-medium" : "text-muted-foreground"
                  )}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="inbox">Inbox</SelectItem>
                  <SelectItem value="to_read">To Read</SelectItem>
                  <SelectItem value="reading">Reading</SelectItem>
                  <SelectItem value="read">Read</SelectItem>
                  <SelectItem value="implemented">Implemented</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* TITLE */}
          <div>
            <button
              type="button"
              onClick={onToggleExpand}
              className="text-left text-[15.5px] font-semibold leading-snug tracking-tight text-foreground hover:text-primary transition-colors"
            >
              <Highlighted text={formatDisplayTitle(item.title)} terms={highlightTerms} />
            </button>
          </div>

          {/* AUTHORS */}
          <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[13px] text-muted-foreground">
            {allAuthors.length ? (
              <>
                {shownAuthors.map((author, idx) => (
                  <span key={`${author}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => onFilterAuthor(author)}
                      className="hover:text-foreground hover:underline underline-offset-2"
                    >
                      {author}
                    </button>
                    {idx < shownAuthors.length - 1 && ","}
                  </span>
                ))}
                {!showAllAuthors && allAuthors.length > 10 && (
                  <button
                    type="button"
                    onClick={() => setShowAllAuthors(true)}
                    className="ml-1 text-xs font-medium text-primary hover:underline underline-offset-2"
                  >
                    +{allAuthors.length - 8} more
                  </button>
                )}
              </>
            ) : (
              <span>No author listed</span>
            )}
          </div>

          {/* CLEAN FOOTER ROW: TOPICS & INLINE LINKS */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {visibleTopics.map((t) => (
                <button
                  key={t}
                  type="button"
                  title={t}
                  onClick={() => onFilterTopic(t)}
                  className="rounded bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground hover:bg-accent transition-colors"
                >
                  {t.split(" > ")[1] || t}
                </button>
              ))}
              {visibleTags.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onToggleTag(t)}
                  className="rounded px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                >
                  #{t}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {item.arxiv_id && mainUrl ? (
                <a
                  href={mainUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline underline-offset-2"
                >
                  arXiv:{item.arxiv_id} <ExternalLink className="h-3 w-3" />
                </a>
              ) : mainUrl ? (
                <a
                  href={mainUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline underline-offset-2"
                >
                  Source <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
              {pdfUrl && (
                <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="hover:text-foreground hover:underline underline-offset-2">
                  PDF
                </a>
              )}
              {hfUrl && (
                <a href={hfUrl} target="_blank" rel="noopener noreferrer" className="hover:text-foreground hover:underline underline-offset-2">
                  HF Daily
                </a>
              )}
              {projUrl && (
                <a href={projUrl} target="_blank" rel="noopener noreferrer" className="hover:text-foreground hover:underline underline-offset-2">
                  Project
                </a>
              )}
              {codeUrl && (
                <a href={codeUrl} target="_blank" rel="noopener noreferrer" className="hover:text-foreground hover:underline underline-offset-2">
                  Code
                </a>
              )}

              <button
                type="button"
                onClick={onToggleExpand}
                className={cn(
                  "inline-flex items-center gap-1 font-medium hover:text-foreground transition-colors",
                  hasNotes && "text-primary"
                )}
              >
                <FileText className="h-3 w-3" />
                {hasNotes ? "Notes ●" : isExpanded ? "Hide" : "Notes"}
              </button>

              <button
                type="button"
                onClick={handleCopyBibtex}
                className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
              >
                {copiedBib ? (
                  <>
                    <Check className="h-3 w-3 text-primary" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> BibTeX
                  </>
                )}
              </button>
            </div>
          </div>

          {/* EXPANDABLE ABSTRACT & NOTES */}
          {isExpanded && (
            <div className="mt-3 rounded-md border border-border bg-muted/35 p-4 space-y-3">
              <p className="text-[13.5px] leading-relaxed text-foreground/90">
                <Highlighted text={item.abstract || "No abstract provided."} terms={highlightTerms} />
              </p>

              {(item.tracks?.length || item.methods?.length || item.added_at) && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {item.tracks?.length ? <span>Tracks: {item.tracks.join(", ")}</span> : null}
                  {item.methods?.length ? <span>Methods: {item.methods.join(", ")}</span> : null}
                  {item.added_at ? <span>Synced: {item.added_at}</span> : null}
                </div>
              )}

              <div className="border-t border-border/70 pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Study &amp; Research Notes</span>
                  <span className="font-mono text-[11px] text-muted-foreground">{noteStatus}</span>
                </div>
                <Textarea
                  value={userMeta.notes}
                  onChange={(e) => {
                    onUpdateMeta({ notes: e.target.value });
                    setNoteStatus(e.target.value.trim() ? "Saved ✓" : "Cleared");
                  }}
                  placeholder="Key takeaways, architecture details, hyperparameters, or follow-up ideas…"
                />
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs text-muted-foreground mr-1">Collections:</span>
                  {collections.map((c) => {
                    const active = userMeta.collections.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onToggleCollection(c)}
                        className={cn(
                          "rounded px-2 py-0.5 text-[11px] font-medium border transition-colors",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                        )}
                      >
                        {active ? "✓ " : "+ "}
                        {c}
                      </button>
                    );
                  })}
                  {item.isCustom && onDeleteCustom && (
                    <Button variant="outline" size="sm" className="ml-auto h-6 px-2 text-[11px]" onClick={onDeleteCustom}>
                      <Trash2 className="h-3 w-3" /> Delete Custom
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
