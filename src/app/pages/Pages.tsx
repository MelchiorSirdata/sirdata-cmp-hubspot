import React, { useEffect, useState } from "react";
import {
  Text,
  Heading,
  Flex,
  Tile,
  Divider,
  LoadingSpinner,
  Alert,
  Button,
  hubspot,
} from "@hubspot/ui-extensions";
import {
  createPageRouter,
  PageRoutes,
  PageTitle,
  PageBreadcrumbs,
} from "@hubspot/ui-extensions/pages";

const STATS_URL = "https://hubspot.sirdata.io/stats";

type Stats = {
  total: number;
  granted: number;
  denied: number;
  pending: number;
  exempt_deliverability: number;
  unknown: number;
};

const Kpi = ({ label, value, hint }: { label: string; value: string; hint?: string }) => (
  <Tile>
    <Heading>{value}</Heading>
    <Text format={{ fontWeight: "bold" }}>{label}</Text>
    {hint ? <Text variant="microcopy">{hint}</Text> : null}
  </Tile>
);

const AppHomePage = () => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setError(null);
    hubspot
      .fetch(STATS_URL, { method: "GET", timeout: 15000 })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: Stats) => setStats(data))
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const pct = (n: number) =>
    stats && stats.total > 0 ? `${Math.round((n / stats.total) * 100)} % des contacts` : undefined;

  return (
    <>
      <PageBreadcrumbs>
        <PageBreadcrumbs.Current>Consentement tracking email</PageBreadcrumbs.Current>
      </PageBreadcrumbs>
      <PageTitle>Sirdata CMP — Consentement tracking email</PageTitle>

      <Text>
        Statuts de consentement synchronisés depuis votre CMP Sirdata (ABconsent). Envoyez vos
        emails trackés aux contacts « Consenti » uniquement.
      </Text>
      <Divider />

      {loading && <LoadingSpinner label="Chargement des statistiques…" />}

      {error && (
        <Alert title="Statistiques indisponibles" variant="warning">
          Impossible de joindre le service Sirdata ({error}). Vérifiez que l'app est bien
          connectée, puis réessayez.
        </Alert>
      )}

      {stats && !loading && (
        <>
          <Flex direction="row" gap="md" wrap="wrap">
            <Kpi label="✅ Consentis" value={String(stats.granted)} hint={pct(stats.granted)} />
            <Kpi label="⛔ Refusés" value={String(stats.denied)} hint={pct(stats.denied)} />
            <Kpi label="⏳ En attente" value={String(stats.pending)} hint={pct(stats.pending)} />
            <Kpi
              label="📬 Exemption délivrabilité"
              value={String(stats.exempt_deliverability)}
              hint={pct(stats.exempt_deliverability)}
            />
            <Kpi
              label="❔ Sans statut"
              value={String(stats.unknown)}
              hint="Contacts jamais passés par la CMP"
            />
          </Flex>
          <Divider />
          <Text variant="microcopy">
            {`Total contacts : ${stats.total}. Les statuts sont mis à jour en continu par le tag Sirdata sur votre site.`}
          </Text>
          <Button onClick={load}>Actualiser</Button>
        </>
      )}
    </>
  );
};

const PageRouter = createPageRouter(
  <PageRoutes>
    <PageRoutes.IndexRoute component={AppHomePage} />
  </PageRoutes>
);

hubspot.extend<"pages">(() => <PageRouter />);
