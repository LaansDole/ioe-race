import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { ResultRow } from '@ioe-race/shared';
import { ApiError, api } from '../api/client';
import { errorText } from '../i18n';
import { FixedDigits } from '../ui/FixedDigits';
import { Plate } from '../ui/Plate';
import { formatTime } from '../ui/format';

export function ResultsTable({ sessionId, barrierCount }: { sessionId: string; barrierCount: number }) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<ResultRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api.get<ResultRow[]>(`/api/sessions/${sessionId}/results`).then(
      (r) => {
        if (live) setRows(r);
      },
      (e: unknown) => {
        if (live) setError(e instanceof ApiError ? e.code : 'network');
      },
    );
    return () => {
      live = false;
    };
  }, [sessionId]);

  return (
    <section className="results">
      <h2 className="t-headline">{t('results.title')}</h2>
      {error && <p role="alert">{errorText(error)}</p>}
      {!rows && !error && <p>{t('results.loading')}</p>}
      {rows && rows.length === 0 && <p>{t('results.empty')}</p>}
      {rows && rows.length > 0 && (
        <table data-testid="results-table">
          <thead>
            <tr>
              <th>{t('results.rank')}</th>
              <th>{t('results.player')}</th>
              <th>{t('results.barriers')}</th>
              <th>{t('results.penalties')}</th>
              <th>{t('results.points')}</th>
              <th>{t('results.finish')}</th>
              <th>{t('results.total')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.playerId} data-testid={`results-row-${r.rank}`}>
                <td>
                  <FixedDigits value={String(r.rank)} />
                </td>
                <td>
                  <Plate carIndex={r.carIndex} nickname={r.nickname} size="sm" finished={r.finishMs !== null} />
                </td>
                <td>
                  <FixedDigits value={`${r.barrier}/${barrierCount}`} />
                </td>
                <td>{r.penalties}</td>
                <td>{r.points}</td>
                <td>
                  <FixedDigits value={formatTime(r.finishMs)} />
                </td>
                <td>
                  <FixedDigits value={formatTime(r.totalTimeMs)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="results-actions">
        <a data-testid="results-csv" className="host-link" href={`/api/sessions/${sessionId}/results.csv`} download>
          {t('results.csv')}
        </a>
        <Link data-testid="results-back" className="host-link" to="/teacher">
          {t('results.back')}
        </Link>
      </div>
    </section>
  );
}
