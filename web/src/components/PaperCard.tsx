import { Fragment, useState } from "react";
import { Check, Copy, ExternalLink, Star, Trash2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatDisplayTitle, formatMetricBadge, makeBibtex, safeUrl } from "@/lib/research";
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
  onFilterPolicy?: (policy: string) => void;
  onFilterFramework?: (fw: string) => void;
  onFilterEntity?: (entity: string) => void;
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

/** Compute 1..4 impact dots matching HexBrain's 4-dot severity indicator */
function getImpactTier(item: ResearchItem, starred: boolean): number {
  if (starred || (item.citations || 0) >= 1000 || (item.upvotes || 0) >= 40 || (item.stars || 0) >= 3000) return 4;
  if ((item.citations || 0) >= 50 || (item.upvotes || 0) >= 15 || (item.stars || 0) >= 500) return 3;
  if ((item.citations || 0) >= 5 || (item.upvotes || 0) >= 4 || item.code || item.project) return 2;
  return 1;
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
  onFilterPolicy,
  onFilterFramework,
  onFilterEntity,
  onToggleTag,
  onDeleteCustom,
}: PaperCardProps) {
  const [showAllAuthors, setShowAllAuthors] = useState(false);
  const [copiedBib, setCopiedBib] = useState(false);
  const [noteStatus, setNoteStatus] = useState<string>(userMeta.notes.trim() ? "Saved locally" : "Auto-saves on typing");

  const domains = item.domains?.length ? item.domains : ["AI and ML"];
  const allAuthors = item.authors || [];
  const shownAuthors = showAllAuthors || allAuthors.length <= 8 ? allAuthors : allAuthors.slice(0, 6);
  const hasNotes = Boolean(userMeta.notes.trim());
  const impactLevel = getImpactTier(item, userMeta.starred);

  const shortVenue = item.venue && item.venue.length <= 36 ? item.venue : "";
  const sourceStr = (item.sources || []).filter((s) => s !== "Conference / Index").join(", ");
  const labLabel = item.labs?.length ? item.labs.slice(0, 2).join(", ") : "";
  const regionLabel = !labLabel && item.regions?.length ? item.regions[0] : "";

  const subMeta = [
    ...domains,
    labLabel || regionLabel,
    shortVenue,
    item.published || item.added_at || "",
    sourceStr,
  ]
    .filter(Boolean)
    .join(" · ");

  const visibleTopics = (item.topics || []).filter((t) => !t.endsWith("General")).slice(0, 2);
  const visiblePolicies = (item.policies || []).slice(0, 2);
  const visibleFrameworks = (item.frameworks || []).slice(0, 2);
  const visibleTags = (item.tags || []).slice(0, 3);
  const entityType = item.entity_type || (item.kind === "repo" ? "Framework / Tool" : "Research Finding");

  const mainUrl = safeUrl(item.url);
  const pdfUrl = safeUrl(item.pdf);
  const projUrl = safeUrl(item.project);
  const codeUrl = safeUrl(item.code);
  const hfUrl = safeUrl(item.hf_url);
  const bibText = makeBibtex(item);

  const handleCopyBibtex = async () => {
    try {
      await navigator.clipboard.writeText(bibText);
      setCopiedBib(true);
      setTimeout(() => setCopiedBib(false), 1500);
    } catch {
      window.prompt("Copy BibTeX:", bibText);
    }
  };

  return (
    <article className="group relative border-t border-hb-line py-3.5 pr-1 transition-colors">
      {/* HEXBRAIN LEFT HOVER DASH */}
      <span
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute -left-3.5 top-6 h-px w-[6px] bg-hb-hot opacity-0 transition-opacity group-hover:opacity-100"
      />

      <div className="grid grid-cols-[38px_minmax(0,1fr)] sm:grid-cols-[44px_minmax(0,1fr)] md:grid-cols-[44px_minmax(0,1fr)_auto] items-baseline gap-x-3 sm:gap-x-4 gap-y-2">
        {/* COL 1: 4-DOT IMPACT INDICATOR */}
        <div className="flex flex-col gap-1 pt-0.5" title={`Impact tier ${impactLevel}/4 · #${indexNumber}`}>
          <span className="inline-flex gap-[3px]" aria-label={`Impact tier ${impactLevel} of 4`}>
            {[1, 2, 3, 4].map((dot) => {
              const filled = dot <= impactLevel;
              const isHot = impactLevel === 4 && filled;
              return (
                <span
                  key={dot}
                  className={cn(
                    "h-[5px] w-[5px] rounded-full",
                    isHot
                      ? "bg-hb-hot"
                      : filled
                        ? "bg-hb-ink"
                        : "shadow-[inset_0_0_0_1px_#484854]"
                  )}
                />
              );
            })}
          </span>
          <span className="text-[10px] text-hb-dim hb-mono">#{String(indexNumber).padStart(3, "0")}</span>
        </div>

        {/* COL 2: TITLE, DOMAIN/LAB METADATA, AUTHORS & LINKS */}
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-start gap-2">
            <button
              type="button"
              onClick={onToggleExpand}
              className="text-left text-[16.5px] sm:text-[17px] font-normal leading-[1.3] text-hb-ink group-hover:text-hb-hot transition-colors"
            >
              <span className="mr-1.5 text-[14px] text-hb-dim hb-mono">
                {isExpanded ? "−" : "+"}
              </span>
              <Highlighted text={formatDisplayTitle(item.title)} terms={highlightTerms} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-hb-dim hb-mono-half">
            {item._isNew && (
              <span className="rounded-[4px] border border-hb-hot px-1 py-0 text-[10px] text-hb-hot">NEW</span>
            )}
            <button
              type="button"
              onClick={() => onFilterEntity?.(entityType)}
              title="What this artifact is"
              className={cn(
                "rounded-[4px] border px-1.5 py-0 text-[10.5px] hb-mono transition-colors",
                entityType === "Policy / Model"
                  ? "border-hb-hot/60 text-hb-hot"
                  : entityType === "Framework / Tool"
                    ? "border-hb-ink/40 text-hb-ink"
                    : "border-hb-line text-hb-dim hover:text-hb-ink"
              )}
            >
              {entityType}
            </button>
            <span>{subMeta}</span>
          </div>

          {/* AUTHORS & TAGS */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-hb-dim">
            {allAuthors.length > 0 && (
              <span className="inline-flex flex-wrap items-center gap-x-1">
                {shownAuthors.map((author, idx) => (
                  <span key={`${author}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => onFilterAuthor(author)}
                      className="hover:text-hb-ink hover:underline underline-offset-2"
                    >
                      {author}
                    </button>
                    {idx < shownAuthors.length - 1 && ","}
                  </span>
                ))}
                {!showAllAuthors && allAuthors.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setShowAllAuthors(true)}
                    className="ml-1 text-[11.5px] text-hb-hot hover:underline"
                  >
                    +{allAuthors.length - 6} more
                  </button>
                )}
              </span>
            )}

            {(visiblePolicies.length > 0 || visibleFrameworks.length > 0 || visibleTopics.length > 0 || visibleTags.length > 0) && (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                {visiblePolicies.map((p) => (
                  <button
                    key={`pol-${p}`}
                    type="button"
                    title="Policy architecture"
                    onClick={() => onFilterPolicy?.(p)}
                    className="rounded-[4px] border border-hb-hot/40 bg-hb-inset px-1.5 py-0.5 text-[10.5px] text-hb-hot hover:border-hb-hot hb-mono-half"
                  >
                    Policy: {p}
                  </button>
                ))}
                {visibleFrameworks.map((fw) => (
                  <button
                    key={`fw-${fw}`}
                    type="button"
                    title="Framework / Simulator"
                    onClick={() => onFilterFramework?.(fw)}
                    className="rounded-[4px] border border-hb-line bg-hb-raise px-1.5 py-0.5 text-[10.5px] text-hb-ink hover:border-hb-ink/60 hb-mono-half"
                  >
                    FW: {fw}
                  </button>
                ))}
                {visibleTopics.map((t) => (
                  <button
                    key={t}
                    type="button"
                    title={t}
                    onClick={() => onFilterTopic(t)}
                    className="rounded-[4px] bg-hb-raise px-1.5 py-0.5 text-[11px] text-hb-dim hover:text-hb-ink hb-mono-half"
                  >
                    {t.split(" > ")[1] || t}
                  </button>
                ))}
                {visibleTags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onToggleTag(t)}
                    className="text-[11px] text-hb-dim hover:text-hb-hot hb-mono-half"
                  >
                    #{t}
                  </button>
                ))}
              </span>
            )}
          </div>

          {/* EXTERNAL LINKS ROW */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 pt-0.5 text-[12px] hb-mono-half">
            {item.arxiv_id && mainUrl ? (
              <a
                href={mainUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot hover:decoration-hb-hot"
              >
                arXiv:{item.arxiv_id} <ExternalLink className="h-3 w-3" />
              </a>
            ) : mainUrl ? (
              <a
                href={mainUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-hb-ink underline decoration-hb-dim underline-offset-[3px] hover:text-hb-hot hover:decoration-hb-hot"
              >
                Source <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
            {pdfUrl && (
              <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="text-hb-dim hover:text-hb-ink">
                PDF
              </a>
            )}
            {hfUrl && (
              <a href={hfUrl} target="_blank" rel="noopener noreferrer" className="text-hb-dim hover:text-hb-ink">
                HF Daily
              </a>
            )}
            {projUrl && (
              <a href={projUrl} target="_blank" rel="noopener noreferrer" className="text-hb-dim hover:text-hb-ink">
                Project
              </a>
            )}
            {codeUrl && (
              <a href={codeUrl} target="_blank" rel="noopener noreferrer" className="text-hb-dim hover:text-hb-ink">
                Code
              </a>
            )}
            <button
              type="button"
              onClick={onToggleExpand}
              className={cn(
                "text-left transition-colors",
                hasNotes ? "text-hb-hot" : "text-hb-dim hover:text-hb-ink"
              )}
            >
              {hasNotes ? "Notes ●" : isExpanded ? "Close" : "Abstract & Notes"}
            </button>
          </div>
        </div>

        {/* COL 3: RIGHT TABULAR METRICS + STAR + STATUS */}
        <div className="col-start-2 md:col-start-3 flex items-center justify-start md:justify-end gap-2.5 pt-1 md:pt-0">
          <span className="text-[12.5px] text-hb-ink hb-mono whitespace-nowrap">
            {formatMetricBadge(item, "popular")}
          </span>

          <button
            type="button"
            onClick={() => onUpdateMeta({ starred: !userMeta.starred })}
            aria-label="Star item"
            title="Star / Prioritize"
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-[5px] bg-hb-raise transition-colors hover:bg-hb-line",
              userMeta.starred ? "text-hb-hot" : "text-hb-dim hover:text-hb-ink"
            )}
          >
            <Star className={cn("h-3.5 w-3.5", userMeta.starred && "fill-current")} />
          </button>

          <Select
            value={userMeta.status || "inbox"}
            onValueChange={(val) => onUpdateMeta({ status: (val === "inbox" ? "" : val) as ReadingStatus })}
          >
            <SelectTrigger
              aria-label="Reading status"
              className={cn(
                "h-7 w-[108px] text-[11.5px]",
                userMeta.status && "border-hb-hot/70 text-hb-hot"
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

      {/* EXPANDED +/− ACCORDION DRAWER: SEPARATED IDENTIFICATION vs FINDINGS & NOTES */}
      {isExpanded && (
        <div className="hb-accordion-open mt-4 ml-0 sm:ml-[58px] space-y-4 rounded-[8px] border border-hb-line bg-hb-inset p-4 sm:p-5">
          {/* PART 1: WHAT IT IS · POLICIES VS FRAMEWORKS */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-b border-hb-line pb-3 text-[12px]">
            <div>
              <div className="text-[10.5px] uppercase tracking-[0.06em] text-hb-dim hb-mono-half mb-1">
                What it is
              </div>
              <button
                type="button"
                onClick={() => onFilterEntity?.(entityType)}
                className="text-hb-ink hover:text-hb-hot hb-mono-half"
              >
                {entityType} ({item.kind || "paper"})
              </button>
            </div>
            <div>
              <div className="text-[10.5px] uppercase tracking-[0.06em] text-hb-dim hb-mono-half mb-1">
                Policies &amp; Models
              </div>
              {item.policies?.length ? (
                <div className="flex flex-wrap gap-1">
                  {item.policies.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onFilterPolicy?.(p)}
                      className="rounded-[4px] border border-hb-hot/40 px-1.5 py-0.5 text-[11px] text-hb-hot hover:border-hb-hot"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="text-hb-dim/70">—</span>
              )}
            </div>
            <div>
              <div className="text-[10.5px] uppercase tracking-[0.06em] text-hb-dim hb-mono-half mb-1">
                Frameworks &amp; Sims
              </div>
              {item.frameworks?.length ? (
                <div className="flex flex-wrap gap-1">
                  {item.frameworks.map((fw) => (
                    <button
                      key={fw}
                      type="button"
                      onClick={() => onFilterFramework?.(fw)}
                      className="rounded-[4px] border border-hb-line bg-hb-raise px-1.5 py-0.5 text-[11px] text-hb-ink hover:border-hb-dim"
                    >
                      {fw}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="text-hb-dim/70">—</span>
              )}
            </div>
          </div>

          {/* PART 2: RESEARCH FINDINGS & ABSTRACT */}
          <div>
            <div className="text-[10.5px] uppercase tracking-[0.06em] text-hb-hot hb-mono-half mb-1.5">
              Research findings &amp; summary
            </div>
            <p className="text-[14.5px] leading-[1.6] text-hb-ink/95">
              <Highlighted text={item.abstract || "No abstract provided."} terms={highlightTerms} />
            </p>
          </div>

          {(item.tracks?.length || item.methods?.length || item.added_at) && (
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-hb-dim hb-mono-half">
              {item.tracks?.length ? <span>Tracks: {item.tracks.join(", ")}</span> : null}
              {item.methods?.length ? <span>Methods: {item.methods.join(", ")}</span> : null}
              {item.added_at ? <span>Synced: {item.added_at}</span> : null}
            </div>
          )}

          {/* STUDY NOTES */}
          <div className="border-t border-hb-line pt-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-hb-dim hb-mono-half">Study &amp; research notes</span>
              <span className="text-[11px] text-hb-hot hb-mono-half">{noteStatus}</span>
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
              <span className="text-[11.5px] text-hb-dim hb-mono-half mr-1">Collections:</span>
              {collections.map((c) => {
                const active = userMeta.collections.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onToggleCollection(c)}
                    className={cn(
                      "rounded-[5px] px-2 py-0.5 text-[11px] transition-colors hb-mono-half",
                      active
                        ? "bg-hb-ink text-hb-bg"
                        : "bg-hb-raise text-hb-dim hover:bg-hb-line hover:text-hb-ink"
                    )}
                  >
                    {active ? "✓ " : "+ "}
                    {c}
                  </button>
                );
              })}
              {item.isCustom && onDeleteCustom && (
                <button
                  type="button"
                  onClick={onDeleteCustom}
                  className="ml-auto inline-flex items-center gap-1 rounded-[5px] bg-hb-raise px-2 py-0.5 text-[11px] text-hb-red hover:bg-hb-line"
                >
                  <Trash2 className="h-3 w-3" /> Delete Custom
                </button>
              )}
            </div>
          </div>

          {/* HEXBRAIN CODE BLOCK FOR BIBTEX */}
          <figure className="overflow-hidden rounded-[8px] border border-hb-line bg-[#0c0c0e]">
            <figcaption className="flex h-[34px] items-center justify-between border-b border-hb-line bg-hb-raise px-3 text-[11px] uppercase tracking-[0.08em] hb-mono-half">
              <span className="inline-flex items-center gap-2">
                <span className="h-[5px] w-[5px] rounded-full bg-hb-hot" />
                <span className="text-hb-ink">BibTeX Citation</span>
                <span className="text-hb-dim">· 5 lines</span>
              </span>
              <button
                type="button"
                onClick={handleCopyBibtex}
                className="inline-flex items-center gap-1 text-hb-dim hover:text-hb-hot transition-colors"
              >
                {copiedBib ? (
                  <>
                    <Check className="h-3 w-3 text-hb-hot" /> COPIED
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> COPY
                  </>
                )}
              </button>
            </figcaption>
            <pre className="overflow-x-auto p-3 text-[12px] leading-relaxed text-[#e2e2e8] hb-mono">
              <code>{bibText}</code>
            </pre>
          </figure>
        </div>
      )}
    </article>
  );
}
