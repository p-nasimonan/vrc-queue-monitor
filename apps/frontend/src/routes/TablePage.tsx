import { EventTable } from "@/components/EventTable";
import { config } from "@/lib/config";

export function TablePage() {
  return <EventTable initialEvents={[]} siteName={config.siteName} />;
}
