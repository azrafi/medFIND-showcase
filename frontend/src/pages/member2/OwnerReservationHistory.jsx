// Member 2 - Feature 3: Owner reservation history (F3-03)
import { useState } from 'react';
import { useApi } from '../../lib/useApi';
import { dateOnly, taka } from '../../lib/format';
import OwnerGate from '../../components/OwnerGate';
import { EmptyState, ErrorBox, LinkButton, Loading, PageHeader, Pagination, StatusBadge, Table } from '../../components/ui';
import { EMPTY_FILTERS, HistoryFilters } from './ReservationHistory';

export default function OwnerReservationHistory() {
  const [query, setQuery] = useState(EMPTY_FILTERS);
  const { data, error, loading, reload } = useApi('/owner/reservation-history', query);
  if (error && error.status === 404) return <OwnerGate error={error} onRetry={reload} />; // no pharmacy yet
  return (
    <>
      <PageHeader crumbs={[{ label: 'Reservations', to: '/owner/reservations' }, { label: 'History' }]} title="Reservation history"
        subtitle="Finished reservations at your pharmacy, with the price at the time of each request." />
      <HistoryFilters query={query} onChange={setQuery} counts={data && data.counts} />
      {error ? <ErrorBox error={error} onRetry={reload} /> : loading && !data ? <Loading /> : data.reservations.length === 0 ? (
        <EmptyState icon="🧾" title="No finished reservations in this list">Reservations appear here once they are collected, rejected, cancelled or expired.</EmptyState>
      ) : (
        <>
          <Table head={['ID', 'Patient', 'Medicine', 'Pickup date', 'Quantity', 'Unit price', 'Total', 'Status', 'Action']}>
            {data.reservations.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50/60">
                <td className="px-5 py-3.5 font-semibold">#{r.code}</td>
                <td className="px-5 py-3.5"><p className="font-medium">{r.patient.name}</p><p className="text-xs text-slate-500">{r.patient.phone || '-'}</p></td>
                <td className="px-5 py-3.5">{r.medicine}</td>
                <td className="whitespace-nowrap px-5 py-3.5">{dateOnly(r.pickupAt)}</td>
                <td className="px-5 py-3.5">{r.quantity}</td>
                <td className="whitespace-nowrap px-5 py-3.5">{taka(r.unitPrice)}</td>
                <td className="whitespace-nowrap px-5 py-3.5">{taka(r.totalPrice)}</td>
                <td className="px-5 py-3.5"><StatusBadge status={r.status} />{r.rejectionReason && <p className="mt-1 text-xs text-slate-500">{r.rejectionReason}</p>}</td>
                <td className="px-5 py-3.5"><LinkButton size="sm" variant="secondary" to={`/owner/reservations/${r.id}`}>View</LinkButton></td>
              </tr>
            ))}
          </Table>
          <Pagination pagination={data.pagination} onPage={(page) => setQuery({ ...query, page })} />
        </>
      )}
    </>
  );
}
