import { EventList } from "@/components/EventList";
import { config } from "@/lib/config";

export function HomePage() {
  return <EventList initialEvents={[]} siteName={config.siteName} />;
}
