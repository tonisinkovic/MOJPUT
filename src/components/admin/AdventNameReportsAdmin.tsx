import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  adminDismissNameReport,
  adminFetchNameReports,
  adminResetReportedName,
  isAdminApiError,
  type AdventNameReport,
} from "@/lib/adventLeagueAdminApi";

export function AdventNameReportsAdmin() {
  const [reports, setReports] = useState<AdventNameReport[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await adminFetchNameReports();
    if (isAdminApiError(res) || !res.data) {
      setError(res.success ? "Prijave nisu učitane." : res.message);
      return;
    }
    setError("");
    setReports(res.data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Prijave imena na ljestvici</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {reports.length === 0 && !error ? (
          <p className="text-sm text-muted-foreground">Nema otvorenih prijava.</p>
        ) : null}
        {reports.map((report) => (
          <div key={report.id} className="flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold">{report.currentUsername}</p>
              <p className="text-xs text-muted-foreground">
                Prijavljeno kao „{report.usernameSnapshot}” · prijavio/la {report.reporterUsername}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => void adminResetReportedName(report.id).then(load)}
              >
                Resetiraj ime
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => void adminDismissNameReport(report.id).then(load)}>
                Odbaci
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
