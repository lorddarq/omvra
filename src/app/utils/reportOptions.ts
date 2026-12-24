/** What someone chose in the report window. */
export interface ReportOptions {
  /** What it is about. "all" is the whole project, or every agent. */
  covers: string;
  include: string[];
  /** Without names there are only counts and totals, for sharing outside the team. */
  names: boolean;
}

export interface ReportSetup {
  title: string;
  covers: Array<{ id: string; label: string }>;
  include: Array<{ id: string; label: string; off?: boolean }>;
  namesDetail: string;
  totalsDetail: string;
  buildHtml: (options: ReportOptions) => string;
  fileName: (options: ReportOptions) => string;
  /** For the message when saving fails. */
  entityLabel: string;
}
