// Member 2 - Feature 3: Reservation history (F3-01) and reorder dialog (F3-02)
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { dateOnly, localDate, taka } from '../../lib/format';
import {
  Button, Chips, EmptyState, ErrorBox, Field, FileInput, InfoRows, Input, LinkButton, Loading, Modal, Notice, PageHeader,
  Pagination, StatusBadge, Table,
} from '../../components/ui';

export const EMPTY_FILTERS = { status: '', from: '', to: '', page: 1, limit: 10 };

/** Status chips and pickup date range, shared by the patient and the owner history pages. */
export function HistoryFilters({ query, onChange, counts: c }) {
  const set = (patch) => onChange({ ...query, ...patch, page: 1 });
  const filtered = query.status || query.from || query.to;
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <Chips value={query.status} onChange={(status) => set({ status })} options={[
        { value: '', label: 'All', count: c?.all },
        { value: 'Collected', label: 'Collected', count: c?.collected },
        { value: 'Rejected', label: 'Rejected', count: c?.rejected },
        { value: 'Cancelled', label: 'Cancelled', count: c?.cancelled },
        { value: 'Expired', label: 'Expired', count: c?.expired },
      ]} />
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Pickup from"><Input type="date" max={query.to || undefined} value={query.from} onChange={(e) => set({ from: e.target.value })} /></Field>
        <Field label="Pickup to"><Input type="date" min={query.from || undefined} value={query.to} onChange={(e) => set({ to: e.target.value })} /></Field>
        {filtered && <Button variant="ghost" onClick={() => onChange(EMPTY_FILTERS)}>Clear filters</Button>}
      </div>
    </div>
  );
}

export default function ReservationHistory() {
  const [query, setQuery] = useState(EMPTY_FILTERS);
  const { data, error, loading, reload } = useApi('/reservation-history', query);
  const [reordering, setReordering] = useState(null);
  const filtered = query.status || query.from || query.to;

  return (
    <>
      <PageHeader crumbs={[{ label: 'My reservations', to: '/reservations' }, { label: 'History' }]} title="Reservation history"
        subtitle="Your finished reservations, with the price at the time of each request." />
      <HistoryFilters query={query} onChange={setQuery} counts={data && data.counts} />
      {error ? <ErrorBox error={error} onRetry={reload} /> : loading && !data ? <Loading /> : data.reservations.length === 0 ? (
        <EmptyState icon="🧾" title={filtered ? 'No reservations match these filters' : 'No finished reservations yet'}
          actions={!filtered && <LinkButton to="/reservations">View my reservations</LinkButton>}>
          Reservations appear here once they are collected, rejected, cancelled or expired.
        </EmptyState>
      ) : (
        <>
          <Table head={['ID', 'Medicine / pharmacy', 'Pickup date', 'Quantity', 'Unit price', 'Total', 'Status', 'Action']}>
            {data.reservations.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50/60">
                <td className="px-5 py-3.5 font-semibold">#{r.code}</td>
                <td className="px-5 py-3.5"><p className="font-medium">{r.medicine}</p><p className="text-xs text-slate-500">{r.pharmacy}</p></td>
                <td className="whitespace-nowrap px-5 py-3.5">{dateOnly(r.pickupAt)}</td>
                <td className="px-5 py-3.5">{r.quantity}</td>
                <td className="whitespace-nowrap px-5 py-3.5">{taka(r.unitPrice)}</td>
                <td className="whitespace-nowrap px-5 py-3.5">{taka(r.totalPrice)}</td>
                <td className="px-5 py-3.5"><StatusBadge status={r.status} />{r.rejectionReason && <p className="mt-1 text-xs text-slate-500">{r.rejectionReason}</p>}</td>
                <td className="px-5 py-3.5">
                  <div className="flex gap-2">
                    <LinkButton size="sm" variant="secondary" to={`/reservations/${r.id}`}>View</LinkButton>
                    <Button size="sm" onClick={() => setReordering(r)}>Reorder</Button>
                  </div>
                </td>
              </tr>
            ))}
          </Table>
          <Pagination pagination={data.pagination} onPage={(page) => setQuery({ ...query, page })} />
        </>
      )}
      {reordering && <ReorderModal reservation={reordering} onClose={() => setReordering(null)} />}
    </>
  );
}

function ReorderModal({ reservation, onClose }) {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useApi(`/reservation-history/${reservation.id}/reorder`);
  const [form, setForm] = useState({ pickupDate: localDate(1) }); // quantity and time start from the server's suggestions
  const [prescription, setPrescription] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const current = data && data.current;
  const quantity = form.quantity ?? (data ? String(data.suggestedQuantity) : '');
  const pickupTime = form.pickupTime ?? (data ? data.suggestedPickupTime : '');
  const set = (patch) => setForm({ ...form, ...patch });

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    const fd = new FormData();
    fd.append('quantity', quantity);
    fd.append('pickupDate', form.pickupDate);
    fd.append('pickupTime', pickupTime);
    fd.append('expectedUnitPrice', String(current.pricePerUnit));
    if (prescription) fd.append('prescription', prescription);
    try {
      const res = await api(`/reservation-history/${reservation.id}/reorder`, { method: 'POST', form: fd });
      navigate(`/reservations/${res.reservation.id}/submitted`);
    } catch (err) {
      setSaveError(err);
      setSaving(false);
      reload(); // price or stock may have changed: show the latest before the patient confirms again
    }
  }

  const ready = data && data.canReorder;
  const blocked = saving || loading || !quantity || (ready && data.prescriptionRequired && !prescription);
  return (
    <Modal open size="lg" title={`Reorder #${reservation.code}`} onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>{ready ? 'Cancel' : 'Close'}</Button>
        {ready && <Button type="submit" form="reorder-form" loading={saving} disabled={blocked}>Send reservation request</Button>}
      </>}>
      {error ? <ErrorBox error={error} onRetry={reload} /> : !data ? <Loading label="Checking price and stock..." /> : (
        <div className="space-y-4">
          <div>
            <p className="font-bold">{reservation.medicine}</p>
            <p className="text-sm text-slate-500">{reservation.pharmacy}</p>
          </div>
          <ErrorBox error={saveError} />
          {!data.canReorder && (
            <Notice tone="red" title="This order cannot be repeated right now">
              {data.blockedReason}
              <div className="mt-3">
                {data.activeReservation
                  ? <LinkButton size="sm" variant="secondary" to={`/reservations/${data.activeReservation.id}`}>View #{data.activeReservation.code}</LinkButton>
                  : <LinkButton size="sm" variant="secondary" to={`/medicines/${reservation.medicineId}`}>See other pharmacies</LinkButton>}
              </div>
            </Notice>
          )}
          {data.priceChanged && (
            <Notice title={`The price has gone ${data.priceDifference > 0 ? 'up' : 'down'}`}>
              {taka(data.previous.unitPrice)} per unit then, {taka(current.pricePerUnit)} now.
            </Notice>
          )}
          {ready && data.stockIsLower && (
            <Notice title="Less stock than your last order">You ordered {data.previous.quantity}; only {current.reservableQuantity} can be reserved now.</Notice>
          )}
          <InfoRows rows={[
            ['Last order', `${data.previous.quantity} x ${taka(data.previous.unitPrice)} = ${taka(data.previous.totalPrice)}`],
            current && ['Price now', `${taka(current.pricePerUnit)} / unit`],
            current && ['Can be reserved now', current.reservableQuantity],
            ready && ['New estimated total', <span key="t" className="text-lg font-extrabold">{taka(current.pricePerUnit * Number(quantity))}</span>],
          ]} />
          {ready && (
            <form id="reorder-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
              <Field label="Quantity" required>
                <Input type="number" required min="1" max={Math.min(500, current.reservableQuantity)} value={quantity} onChange={(e) => set({ quantity: e.target.value })} />
              </Field>
              <Field label="Pickup date" required>
                <Input type="date" required min={localDate(0)} max={localDate(current.pickupRules.maxDaysAhead)} value={form.pickupDate} onChange={(e) => set({ pickupDate: e.target.value })} />
              </Field>
              <Field label="Pickup time" required hint={current.pickupRules.openingHours}>
                <Input type="time" required value={pickupTime} onChange={(e) => set({ pickupTime: e.target.value })} />
              </Field>
              {data.prescriptionRequired && (
                <div className="sm:col-span-3">
                  <FileInput label="Prescription image (required for this medicine)" hint="Upload a current prescription; the old one is not reused." file={prescription} onChange={setPrescription} />
                </div>
              )}
              <p className="text-xs text-slate-500 sm:col-span-3">{current.note} The new request starts as Pending.</p>
            </form>
          )}
        </div>
      )}
    </Modal>
  );
}
