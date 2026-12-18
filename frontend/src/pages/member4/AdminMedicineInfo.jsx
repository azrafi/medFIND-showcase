// Member 4 - Feature 4: Admin - AI medicine summaries list (F4-01) and generate / edit / review (F4-02)
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { dateTime } from '../../lib/format';
import {
  Badge, Button, Card, Chips, EmptyState, ErrorBox, Field, InfoRows, Input, LinkButton, Loading, Modal, Notice,
  PageHeader, Pagination, SearchInput, StatCard, StatusBadge, Table, Textarea,
} from '../../components/ui';

const STATUS_LABEL = { NotGenerated: 'Not generated', Pending: 'Pending review', Published: 'Published', Rejected: 'Rejected' };
const STATUS_TONE = { NotGenerated: 'gray', Pending: 'amber', Published: 'green', Rejected: 'red' };

export function InfoStatusBadge({ status }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

export default function AdminMedicineInfo() {
  const [query, setQuery] = useState({ status: 'Pending', search: '', page: 1, limit: 10 });
  const { data, error, loading, reload } = useApi('/admin/medicine-info', query);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const c = data && data.counts;

  return (
    <>
      <PageHeader title="AI medicine information" subtitle="Generate plain-language summaries with AI, check them, and publish them on the medicine pages." />
      {c && (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Pending review" value={c.Pending} tone={c.Pending ? 'amber' : undefined} />
          <StatCard label="Published" value={c.Published} tone="teal" />
          <StatCard label="Rejected" value={c.Rejected} />
          <StatCard label="Not generated" value={c.NotGenerated} />
        </div>
      )}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Chips value={query.status} onChange={(status) => setQuery({ ...query, status, page: 1 })} options={[
          { value: 'Pending', label: 'Pending review', count: c && c.Pending },
          { value: 'Published', label: 'Published', count: c && c.Published },
          { value: 'Rejected', label: 'Rejected', count: c && c.Rejected },
          { value: 'NotGenerated', label: 'Not generated', count: c && c.NotGenerated },
          { value: '', label: 'All' },
        ]} />
        <SearchInput className="w-full max-w-xs" placeholder="Search brand or generic name" value={query.search}
          onChange={(e) => setQuery({ ...query, search: e.target.value, page: 1 })} />
      </div>

      {loading && !data ? <Loading /> : data.medicines.length === 0 ? <EmptyState icon="💊" title="No medicines in this list" /> : (
        <>
          <Table head={['Medicine', 'Generic name', 'Form', 'Summary', 'Action']}>
            {data.medicines.map((m) => (
              <tr key={m.id} className="hover:bg-slate-50/60">
                <td className="px-5 py-3.5 font-semibold">{m.name}</td>
                <td className="px-5 py-3.5">{m.genericName}</td>
                <td className="px-5 py-3.5">{m.dosageForm}</td>
                <td className="px-5 py-3.5">
                  <span className="flex flex-wrap items-center gap-2">
                    <InfoStatusBadge status={m.status} />
                    {m.flagCount > 0 && <Badge tone="red">{m.flagCount} flag{m.flagCount === 1 ? '' : 's'}</Badge>}
                  </span>
                </td>
                <td className="px-5 py-3.5">
                  <LinkButton size="sm" variant={m.status === 'NotGenerated' ? 'primary' : 'secondary'} to={`/admin/medicine-info/${m.id}`}>
                    {m.status === 'NotGenerated' ? 'Generate' : 'Review'}
                  </LinkButton>
                </td>
              </tr>
            ))}
          </Table>
          <Pagination pagination={data.pagination} onPage={(page) => setQuery({ ...query, page })} />
        </>
      )}
    </>
  );
}

const EMPTY_FORM = { composition: '', uses: '', sideEffects: '', storage: '' };
const toForm = (content) => ({
  composition: content.composition,
  uses: content.uses.join('\n'),
  sideEffects: content.sideEffects.join('\n'),
  storage: content.storage,
});
const lines = (text) => text.split('\n').map((s) => s.trim()).filter(Boolean);

export function AdminMedicineInfoReview() {
  const { medicineId } = useParams();
  const { data, error, loading, reload, setData } = useApi(`/admin/medicine-info/${medicineId}`);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(null); // which button is working
  const [actionError, setActionError] = useState(null);
  const [message, setMessage] = useState(null);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');

  const info = data && data.info;
  useEffect(() => { if (info) setForm(toForm(info.content)); }, [info]);

  async function run(name, path, options, success) {
    setBusy(name);
    setActionError(null);
    setMessage(null);
    try {
      const result = await api(path, options);
      setData(result);
      setMessage(success);
      return true;
    } catch (err) {
      setActionError(err);
      return false;
    } finally {
      setBusy(null);
    }
  }

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  const m = data.medicine;
  const base = `/admin/medicine-info/${medicineId}`;
  const edited = info && JSON.stringify(toForm(info.content)) !== JSON.stringify(form);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const generate = () => run('generate', `${base}/generate`, { method: 'POST' }, 'A new summary was generated. Check it, then publish it.');
  const save = () => run('save', base, {
    method: 'PUT',
    body: { composition: form.composition, uses: lines(form.uses), sideEffects: lines(form.sideEffects), storage: form.storage },
  }, 'Changes saved. The safety check ran again.');
  const publish = () => run('publish', `${base}/review`, { method: 'PATCH', body: { decision: 'Published' } }, 'Published. Patients now see this summary on the medicine page.');
  const reject = async () => {
    if (await run('reject', `${base}/review`, { method: 'PATCH', body: { decision: 'Rejected', note: note.trim() || undefined } }, 'Summary rejected.')) {
      setRejecting(false);
      setNote('');
    }
  };

  return (
    <>
      <PageHeader title={m.name} badge={info && <InfoStatusBadge status={info.status} />}
        crumbs={[{ label: 'AI medicine information', to: '/admin/medicine-info' }, { label: m.name }]}
        subtitle={`${m.genericName} · ${m.strength} · ${m.dosageForm} · ${m.manufacturer}`}
        actions={<Button variant={info ? 'secondary' : 'primary'} loading={busy === 'generate'} onClick={generate}>{info ? 'Regenerate' : 'Generate with AI'}</Button>} />

      {message && <Notice tone="green" className="mb-4">{message}</Notice>}
      <ErrorBox error={actionError} className="mb-4" />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {!info ? (
            <Card>
              <EmptyState icon="🤖" title="No summary yet" actions={<Button loading={busy === 'generate'} onClick={generate}>Generate with AI</Button>}>
                The AI writes the composition, common uses, common side effects and storage. Nothing is shown to patients until you publish it.
              </EmptyState>
            </Card>
          ) : (
            <Card title="Summary" action={<span className="text-xs text-slate-500">Uses and side effects: one per line, up to 5</span>}>
              {info.flags.length > 0 && (
                <Notice tone="red" title={`Safety check: ${info.flags.length} problem${info.flags.length === 1 ? '' : 's'} found`} className="mb-5">
                  <ul className="list-disc pl-5">{info.flags.map((f) => <li key={f}>{f}</li>)}</ul>
                  <p className="mt-2">Remove the doses, diagnoses or substitutes and save. A flagged summary cannot be published.</p>
                </Notice>
              )}
              <div className="space-y-4">
                <Field label="Composition" required><Textarea value={form.composition} maxLength={400} onChange={set('composition')} /></Field>
                <Field label="Common uses" required><Textarea value={form.uses} onChange={set('uses')} /></Field>
                <Field label="Common side effects" required><Textarea value={form.sideEffects} onChange={set('sideEffects')} /></Field>
                <Field label="Storage" required><Input value={form.storage} maxLength={400} onChange={set('storage')} /></Field>
              </div>
              <div className="mt-5 flex flex-wrap justify-end gap-3">
                <Button variant="secondary" disabled={!edited} loading={busy === 'save'} onClick={save}>Save changes</Button>
                <Button variant="danger" disabled={edited || info.status === 'Rejected'} onClick={() => setRejecting(true)}>Reject</Button>
                <Button disabled={edited || info.flags.length > 0 || info.status === 'Published'} loading={busy === 'publish'} onClick={publish}>Publish</Button>
              </div>
              {edited && <p className="mt-2 text-right text-xs text-slate-500">Save your changes before publishing or rejecting.</p>}
            </Card>
          )}
          <Notice tone="amber" title="Shown to patients with every summary">{data.disclaimer}</Notice>
        </div>

        <div className="space-y-6">
          <Card title="Details">
            <InfoRows rows={[
              ['AI mode', data.aiMode],
              info && ['Source', info.source === 'gemini' ? `Gemini (${info.aiModel})` : 'Demo generator'],
              info && ['Generated', `${dateTime(info.generatedAt)}${info.generatedBy ? ` by ${info.generatedBy}` : ''}`],
              info && info.reviewedAt && ['Reviewed', `${dateTime(info.reviewedAt)}${info.reviewedBy ? ` by ${info.reviewedBy}` : ''}`],
              info && info.reviewNote && ['Review note', info.reviewNote],
              ['Prescription only', m.requiresPrescription ? 'Yes' : 'No'],
            ]} />
          </Card>
          {info && (
            <Card title="History">
              <ol className="space-y-3">
                {[...info.history].reverse().map((h, i) => (
                  <li key={`${h.at}-${i}`} className="text-sm">
                    <span className="font-semibold capitalize">{h.action}</span>
                    <span className="text-slate-500"> · {dateTime(h.at)}</span>
                    {h.note && <p className="text-slate-600">{h.note}</p>}
                  </li>
                ))}
              </ol>
            </Card>
          )}
          <Card title="AI rules">
            <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
              <li>No diagnosis of conditions</li>
              <li>No doses, frequencies or "how to take"</li>
              <li>No substitutes or other brands</li>
              <li>The server checks the text and flags anything that breaks these rules</li>
            </ul>
          </Card>
        </div>
      </div>

      <Modal open={rejecting} title="Reject summary" onClose={() => setRejecting(false)}
        footer={<><Button variant="secondary" onClick={() => setRejecting(false)}>Cancel</Button><Button variant="dangerSolid" loading={busy === 'reject'} disabled={!note.trim()} onClick={reject}>Reject</Button></>}>
        <Field label="Reason" required hint="For example: side effects list is incomplete.">
          <Textarea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorBox error={actionError} className="mt-3" />
      </Modal>
    </>
  );
}

/** Patient-facing card on the medicine details page. Shows nothing until an admin publishes a summary. */
export function AiMedicineInfo({ medicineId }) {
  const { data, error } = useApi(`/medicines/${medicineId}/ai-info`);
  if (!data || error) return null; // 404 = no published summary: show nothing
  const c = data.content;
  return (
    <Card className="mb-6" title="About this medicine" action={<StatusBadge status="Verified" label="AI-generated · reviewed by MedFind" />}>
      <p className="text-slate-700">{c.composition}</p>
      <div className="mt-4 grid gap-6 md:grid-cols-3">
        <div>
          <h3 className="mb-2 text-sm font-bold">Common uses</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{c.uses.map((u) => <li key={u}>{u}</li>)}</ul>
        </div>
        <div>
          <h3 className="mb-2 text-sm font-bold">Common side effects</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{c.sideEffects.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
        <div>
          <h3 className="mb-2 text-sm font-bold">Storage</h3>
          <p className="text-sm text-slate-700">{c.storage}</p>
        </div>
      </div>
      <Notice tone="amber" title="Not medical advice" className="mt-5">{data.disclaimer}</Notice>
    </Card>
  );
}
