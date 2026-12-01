// STUB: placeholder for Member 3's Medicine Search & Filter.
// Lists the demo medicines created by backend/scripts/seed.js. The ids are the seed's deterministic
// oid(`medicine:<brandName>`) values, so they stay valid after every re-seed.
import { Badge, Card, LinkButton, Notice, PageHeader } from '../../components/ui';

const DEMO_MEDICINES = [
  { id: '3bec8373567f1e169fbef9cb', name: 'Napa 500 mg', generic: 'Paracetamol' },
  { id: 'bbb251c54609333c5d6cfef2', name: 'Fexo 120 120 mg', generic: 'Fexofenadine' },
  { id: 'f0d40c262d508a24feeb4563', name: 'Seclo 20 20 mg', generic: 'Omeprazole' },
  { id: '3d36800d62b06b5f6b666273', name: 'Moxacil 500 500 mg', generic: 'Amoxicillin', prescription: true },
];

export default function MedicineListStub() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Medicines" subtitle="Demo medicines from the seed script" />
      <Notice tone="blue" title="Placeholder page" className="mb-6">
        Medicine search belongs to another team member and is not part of this showcase. Run <code>npm run seed</code> in
        backend/ and open a demo medicine below.
      </Notice>
      <Card>
        <ul className="divide-y divide-slate-100">
          {DEMO_MEDICINES.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-bold">{m.name}</p>
                <p className="text-sm text-slate-500">{m.generic}</p>
              </div>
              <div className="flex items-center gap-3">
                {m.prescription && <Badge tone="amber">Prescription required</Badge>}
                <LinkButton to={`/medicines/${m.id}`} size="sm" variant="secondary">View details</LinkButton>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
