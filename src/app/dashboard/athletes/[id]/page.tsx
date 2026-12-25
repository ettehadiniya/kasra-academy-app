import React from "react";
import UnifiedAthleteHub from "@/components/UnifiedAthleteHub";

export default async function AthleteUnifiedPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <main className="min-h-screen bg-slate-50 py-4">
      <UnifiedAthleteHub athleteId={id} />
    </main>
  );
}
