import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { fetchInstance, fetchMetrics, type Instance, type Metric } from "@/lib/api";
import { InstanceDetailView } from "@/components/InstanceDetailView";
import { NotFoundPage } from "./NotFoundPage";

export function InstancePage() {
  const { id } = useParams<{ id: string }>();
  const instanceId = parseInt(id ?? "", 10);

  const [instance, setInstance] = useState<Instance | null>(null);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (isNaN(instanceId)) {
      setNotFound(true);
      return;
    }

    Promise.all([fetchInstance(instanceId), fetchMetrics(instanceId, 720)])
      .then(([inst, m]) => {
        setInstance(inst);
        setMetrics(m);
      })
      .catch(() => setNotFound(true));
  }, [instanceId]);

  if (notFound) return <NotFoundPage />;
  if (!instance) return null;

  return <InstanceDetailView instance={instance} metrics={metrics} />;
}
