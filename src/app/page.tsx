import React from "react";
import { HomePageView } from "@/components/home/HomePageView";
import { loadLibraryOverviewForCurrentActor } from "@/services/library";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const overview = await loadLibraryOverviewForCurrentActor();

  if (overview.status === "unavailable") {
    return <HomePageView databaseUnavailable />;
  }

  return (
    <HomePageView
      specialties={overview.specialties.map((item) => ({
        slug: item.slug,
        name: item.name,
        publishedChapterCount: item.publishedChapterCount,
        maturity: item.maturity,
        isPilot: item.isPilot,
      }))}
      totalPublishedChapters={overview.totalPublishedChapters}
    />
  );
}
