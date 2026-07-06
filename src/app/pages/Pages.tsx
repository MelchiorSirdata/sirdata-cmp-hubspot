import React, { useEffect, useState } from "react";
import {
  Text,
  Flex,
  Box,
  Divider,
  LoadingSpinner,
  Alert,
  Button,
  Link,
  StatusTag,
  Statistics,
  StatisticsItem,
  Table,
  TableHead,
  TableRow,
  TableHeader,
  TableBody,
  TableCell,
  ProgressBar,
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

type Variant = "success" | "danger" | "warning" | "info" | "default";

const ROWS: Array<{ key: keyof Stats; label: string; variant: Variant; note: string }> = [
  { key: "granted", label: "Consenti", variant: "success", note: "Tracking ouvertures et clics autorisé" },
  { key: "denied", label: "Refusé", variant: "danger", note: "À exclure des envois trackés" },
  { key: "pending", label: "En attente", variant: "warning", note: "Choix pas encore exprimé" },
  { key: "exempt_deliverability", label: "Exemption délivrabilité", variant: "info", note: "Mesure technique strictement limitée" },
  { key: "unknown", label: "Sans statut", variant: "default", note: "Jamais passés par la CMP" },
];

const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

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

  const expressed = stats ? stats.granted + stats.denied : 0;
  const consentRate = stats && expressed > 0 ? Math.round((stats.granted / expressed) * 100) : null;
  const covered = stats ? stats.total - stats.unknown : 0;

  return (
    <>
      <PageBreadcrumbs>
        <PageBreadcrumbs.Current>Consentement tracking email</PageBreadcrumbs.Current>
      </PageBreadcrumbs>
      <PageTitle>Consentement tracking email</PageTitle>
      <Text variant="microcopy">
        Synchronisé en continu depuis votre CMP Sirdata (IAB TCF v2.2) — recommandation CNIL du 14 avril 2026.
      </Text>

      <Divider distance="md" />

      {loading && (
        <Flex justify="center">
          <LoadingSpinner label="Chargement des statistiques" />
        </Flex>
      )}

      {error && !loading && (
        <Alert title="Statistiques indisponibles" variant="warning">
          Le service Sirdata n'a pas répondu ({error}). Vérifiez que l'app est connectée puis
          réessayez.
        </Alert>
      )}

      {stats && !loading && (
        <>
          <Statistics>
            <StatisticsItem
              label="Taux de consentement"
              number={consentRate !== null ? `${consentRate} %` : "—"}
            >
              <Text variant="microcopy">Parmi les choix exprimés</Text>
            </StatisticsItem>
            <StatisticsItem label="Contacts consentis" number={String(stats.granted)}>
              <Text variant="microcopy">Éligibles au tracking</Text>
            </StatisticsItem>
            <StatisticsItem label="Choix collectés" number={String(covered)}>
              <Text variant="microcopy">{`Sur ${stats.total} contacts`}</Text>
            </StatisticsItem>
          </Statistics>

          <Box paddingTop="md" paddingBottom="lg">
            <ProgressBar
              title={`Couverture de la base : ${pct(covered, stats.total)} %`}
              value={covered}
              maxValue={stats.total || 1}
              variant="success"
            />
          </Box>

          <Table bordered={true}>
            <TableHead>
              <TableRow>
                <TableHeader>Statut</TableHeader>
                <TableHeader>Contacts</TableHeader>
                <TableHeader>Part de la base</TableHeader>
                <TableHeader>Signification</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {ROWS.map((row) => (
                <TableRow key={row.key}>
                  <TableCell>
                    <StatusTag variant={row.variant}>{row.label}</StatusTag>
                  </TableCell>
                  <TableCell>{String(stats[row.key])}</TableCell>
                  <TableCell>{`${pct(stats[row.key] as number, stats.total)} %`}</TableCell>
                  <TableCell>
                    <Text variant="microcopy">{row.note}</Text>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <Divider distance="md" />

          <Flex justify="between" align="center">
            <Text variant="microcopy">
              Preuves de consentement conservées sur chaque fiche contact (référence, source,
              historique horodaté).
            </Text>
            <Flex justify="end" gap="sm">
              <Link href="https://cmp.docs.sirdata.net" external={true}>
                Documentation
              </Link>
              <Button onClick={load} variant="secondary" size="sm">
                Actualiser
              </Button>
            </Flex>
          </Flex>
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
