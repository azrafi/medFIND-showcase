// Member 1 - Module 3: Price history of one catalog medicine
import { useParams } from 'react-router-dom';
import { useApi } from '../../lib/useApi';
import { fullDateTime, taka } from '../../lib/format';
import OwnerGate from '../../components/OwnerGate';
import { Badge, EmptyState, Loading, PageHeader, Table } from '../../components/ui';

const SOURCE = { 'catalog-add': 'Added', 'catalog-edit': 'Manual edit', 'bulk-import': 'Bulk upload' };

export default function PriceHistory() {
  const { id } = useParams();
  const { data, error, loading, reload } = useApi(`/owner/catalog/${id}/price-history`);

  if (error) return <OwnerGate error={error} onRetry={reload} />;
  if (loading || !data) return <Loading />;
  const m = data.item.medicine;

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Medicine Catalog', to: '/owner/catalog' }, { label: `${m.brandName} ${m.strength}` }, { label: 'Price history' }]}
        title="Price history"
        subtitle={`${m.brandName} ${m.strength} · current price ${taka(data.item.price)}`}
      />
      {data.history.length === 0 ? <EmptyState icon="🧾" title="No price changes recorded" /> : (
        <Table head={['Date', 'Old price', 'New price', 'Source']}>
          {data.history.map((h) => (
            <tr key={h._id}>
              <td className="px-5 py-3">{fullDateTime(h.changedAt)}</td>
              <td className="px-5 py-3">{h.oldPrice == null ? '-' : taka(h.oldPrice)}</td>
              <td className="px-5 py-3 font-medium">{taka(h.newPrice)}</td>
              <td className="px-5 py-3"><Badge tone={h.source === 'bulk-import' ? 'blue' : 'gray'}>{SOURCE[h.source] || h.source}</Badge></td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
