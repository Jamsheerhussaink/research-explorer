export type ReadingStatus = "" | "to_read" | "reading" | "read" | "implemented";

export type RankMode = "monthly_top" | "yearly_top" | "all_time" | "trending" | "popular" | "rated";

export type SortMode =
  | "newest"
  | "oldest"
  | "priority"
  | "title_az"
  | "title_za"
  | "authors_desc"
  | RankMode;

export interface ResearchItem {
  id: string;
  kind: "paper" | "book" | "repo" | "blog" | "video" | "resource" | string;
  title: string;
  authors?: string[];
  abstract?: string;
  published?: string;
  updated?: string;
  added_at?: string;
  source?: string;
  sources?: string[];
  arxiv_id?: string;
  url?: string;
  pdf?: string;
  hf_url?: string;
  project?: string;
  code?: string;
  venue?: string;
  categories?: string[];
  keywords?: string[];
  upvotes?: number;
  stars?: number;
  citations?: number;
  language?: string;
  tracks?: string[];
  domains?: string[];
  regions?: string[];
  labs?: string[];
  institutions?: string[];
  countries?: string[];
  areas?: string[];
  topics?: string[];
  methods?: string[];
  policies?: string[];
  frameworks?: string[];
  entity_type?: "Policy / Model" | "Framework / Tool" | "Research Finding" | string;
  tags?: string[];
  manual_tags?: string[];
  isCustom?: boolean;
  _blob?: string;
  _isNew?: boolean;
}

export interface TrackConfig {
  id: string;
  name: string;
  description?: string;
  categories?: string[];
  keywords?: string[];
}

export interface MetaData {
  site?: {
    title?: string;
    subtitle?: string;
    eyebrow?: string;
    new_days?: number;
    max_items?: number;
  };
  tracks?: TrackConfig[];
  default_collections?: string[];
  generated_at?: string;
  generated_date?: string;
  total_items?: number;
  source_counts?: Record<string, number>;
  kind_counts?: Record<string, number>;
}

export interface UserItemMeta {
  status: ReadingStatus;
  starred: boolean;
  notes: string;
  collections: string[];
}

export interface UserState {
  itemsMeta: Record<string, UserItemMeta>;
  collections: string[];
  customItems: ResearchItem[];
}

export interface FilterState {
  q: string;
  q2: string;
  q3: string;
  mode: "and" | "or";
  domain: string;
  region: string;
  stream: string;
  scope: string;
  kind: string;
  source: string;
  year: string;
  month: string;
  area: string;
  topic: string;
  method: string;
  entity: string;
  policy: string;
  framework: string;
  status: string;
  collection: string;
  link: string;
  author: string;
  tags: string[];
  sort: SortMode;
  pageSize: number;
  page: number;
}
