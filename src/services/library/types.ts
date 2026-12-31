import type { DatabaseActorRole } from "@/db/actor";
import type { ContentMaturityState } from "@/domain/navigation";

export type LibraryAccessLevel = "anonymous" | "authenticated";

export type LibraryContentVisibility =
  | "public_selected"
  | "authenticated_only";

export interface LibrarySpecialtyItem {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string | null;
  readonly iconName: string | null;
  readonly isPilot: boolean;
  readonly sortOrder: number;
  readonly publishedChapterCount: number;
  readonly maturity: Extract<
    ContentMaturityState,
    "specialty_registered" | "published"
  >;
}

export interface LibraryDiseaseSummary {
  readonly id: string;
  readonly specialtyId: string;
  readonly parentId: string | null;
  readonly slug: string;
  readonly name: string;
  readonly summary: string;
  readonly icd10Codes: readonly string[];
  readonly visibility: LibraryContentVisibility;
  readonly currentVersion: number;
  readonly lastReviewedAt: Date | null;
  readonly sortOrder: number;
}

export interface LibraryDiseaseTreeNode extends LibraryDiseaseSummary {
  readonly depth: number;
  readonly children: readonly LibraryDiseaseTreeNode[];
}

export type LibraryOverviewResult =
  | {
      readonly status: "ok";
      readonly accessLevel: LibraryAccessLevel;
      readonly actorRole: DatabaseActorRole;
      readonly specialties: readonly LibrarySpecialtyItem[];
      readonly totalPublishedChapters: number;
    }
  | {
      readonly status: "unavailable";
    };

export type SpecialtyLibraryResult =
  | {
      readonly status: "ok";
      readonly accessLevel: LibraryAccessLevel;
      readonly actorRole: DatabaseActorRole;
      readonly specialty: LibrarySpecialtyItem;
      readonly chapterTree: readonly LibraryDiseaseTreeNode[];
      readonly totalPublishedChapters: number;
    }
  | {
      readonly status: "not_found";
    }
  | {
      readonly status: "unavailable";
    };
