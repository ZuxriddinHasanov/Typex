import { UseQueryResult, useQuery } from "@tanstack/solid-query";
import { envConfig } from "virtual:env-config";

export type SiteContentPayload = {
  hero: { title: string; subtitle: string; description: string };
  features: Array<{ icon: string; title: string; description: string }>;
  aboutCards: Array<{ icon: string; title: string; description: string }>;
  footer: { brandName: string; tagline: string; telegram: string };
  legal?: {
    privacy: { title: string; content: string };
    terms: { title: string; content: string };
    security: { title: string; content: string };
  };
};

export function useSiteContentQuery(): UseQueryResult<
  SiteContentPayload | null,
  Error
> {
  return useQuery(() => ({
    queryKey: ["public", "siteContent"],
    queryFn: async (): Promise<SiteContentPayload | null> => {
      try {
        const res = await fetch(`${envConfig.backendUrl}/public/site-content`);
        if (!res.ok) return null;
        const json = (await res.json()) as { data?: SiteContentPayload };
        return json.data ?? null;
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
    retry: 1,
  }));
}
