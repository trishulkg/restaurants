import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MESSAGE_FIELDS, type MessageEvent, type MessageTemplate, type SentMessage } from '@trishul/shared';
import { api, Button, createTexts, TextArea, useFormat } from '@trishul/ui';
import { useState } from 'react';
import { CELL, DataTable, Empty, ErrorLine, Loaded, Page } from './parts.tsx';
import { useTexts } from './texts.ts';

const de = {
  intro: 'Testbetrieb: Es ist noch kein SMS-Anbieter verbunden. Nachrichten werden nur aufgezeichnet, nicht verschickt.', log: 'Letzte Nachrichten', none: 'Noch keine Nachrichten. Sie entstehen, wenn du eine Bestellung annimmst oder fertig meldest.', templates: 'Texte', fields: 'Diese Platzhalter werden ersetzt:', reset: 'Standardtext', head: ['Zeit', 'Bestellung', 'An', 'Text', 'Status'],
  events: { accepted: 'Angenommen', ready: 'Fertig', rejected: 'Abgelehnt', cancelled: 'Storniert', refunded: 'Erstattet' } as Record<MessageEvent, string>, status: { simulated: 'Nicht verschickt (Test)', sent: 'Verschickt', failed: 'Fehlgeschlagen' }, languages: { de: 'Deutsch', en: 'Englisch' },
};
const en: typeof de = {
  intro: 'Test mode: no SMS provider is connected yet. Messages are only recorded, not sent.', log: 'Latest messages', none: 'No messages yet. They appear when you accept an order or mark it ready.', templates: 'Texts', fields: 'These placeholders are replaced:', reset: 'Default text', head: ['Time', 'Order', 'To', 'Text', 'Status'],
  events: { accepted: 'Accepted', ready: 'Ready', rejected: 'Rejected', cancelled: 'Cancelled', refunded: 'Refunded' }, status: { simulated: 'Not sent (test)', sent: 'Sent', failed: 'Failed' }, languages: { de: 'German', en: 'English' },
};
const useOwnTexts = createTexts({ de, en });

export function Messages() {
  const t = useTexts();
  const own = useOwnTexts();
  const { dayTime } = useFormat();
  const messages = useQuery({ queryKey: ['messages'], queryFn: () => api<{ templates: MessageTemplate[]; log: SentMessage[] }>('/admin/messages') });
  return (
    <Page title={t.messages} intro={own.intro}><Loaded query={messages}>{({ templates, log }) => <>
      <h2 className="mb-3 text-2xl">{own.log}</h2>
      {!log.length ? <Empty>{own.none}</Empty> : <DataTable head={own.head}>{log.slice(0, 20).map((m) => <tr key={m.id}><td className={`${CELL} whitespace-nowrap tabular-nums`}>{dayTime(m.at)}</td><td className={`${CELL} tabular-nums`}>{m.orderNumber}</td><td className={`${CELL} whitespace-nowrap tabular-nums`}>{m.phone}</td><td className={`${CELL} min-w-64`}>{m.body}</td><td className={CELL}>{own.status[m.status]}</td></tr>)}</DataTable>}
      <h2 className="mt-10 text-2xl">{own.templates}</h2>
      <p className="mt-2 text-ink-soft">{own.fields} {MESSAGE_FIELDS.map((f) => `{${f}}`).join(' ')}</p>
      <div className="mt-5 grid gap-x-8 gap-y-7 lg:grid-cols-2">{templates.map((m) => <Template key={`${m.event}-${m.locale}-${m.body}`} template={m} />)}</div>
    </>}</Loaded></Page>
  );
}

function Template({ template }: { template: MessageTemplate }) {
  const t = useTexts();
  const own = useOwnTexts();
  const queryClient = useQueryClient();
  const [body, setBody] = useState(template.body);
  const save = useMutation({ mutationFn: (text: string) => api('/admin/messages/template', { event: template.event, locale: template.locale, body: text }), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['messages'] }) });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate(body); }}>
      <TextArea label={`${own.events[template.event]}, ${own.languages[template.locale]}`} rows={3} maxLength={480} value={body} onChange={(e) => setBody(e.target.value)} />
      <ErrorLine error={save.error} />
      <div className="mt-1 -ml-5 flex">{body !== template.body && <Button type="submit" variant="quiet" busy={save.isPending}>{t.save}</Button>}{template.custom && <Button variant="quiet" busy={save.isPending} onClick={() => save.mutate('')}>{own.reset}</Button>}</div>
    </form>
  );
}
