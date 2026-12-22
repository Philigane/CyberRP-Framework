import { useState, type ReactNode } from 'react';
import type { JobsOrgView } from '../../../shared/admin-tools';
import { useT } from '../hooks/use-t';
import { AdminBank } from './admin-bank';
import { AdminGarages } from './admin-garages';
import { AdminColumn, type AdminColumnItem } from './admin-column';
import { JobsCreate, JobsMessages, JobsOrgSheet, JobsTerminals, useJobsAdmin } from './admin-jobs';

type View = 'accounts' | 'machines' | 'terminals' | 'garages' | 'create' | 'org';
const pageIds = ['accounts', 'machines', 'terminals', 'garages'] as const;

/** The « Economy » family: the four pages, then the organisations with their sheet on the right. */
export function AdminEconomy({ frame }: {
  /** Lays out the column and the detail in the menu. */
  frame: (column: ReactNode, detail: ReactNode) => ReactNode;
}) {
  const t = useT();
  const [view, setView] = useState<View>('accounts');
  const [query, setQuery] = useState('');
  const jobs = useJobsAdmin(() => setView('org'));

  const needle = query.trim().toLowerCase();
  const orgs = jobs.orgs.filter((org: JobsOrgView) => !needle || org.name.toLowerCase().includes(needle));
  const items: AdminColumnItem[] = [
    ...pageIds.map((id) => ({ id, label: t(`admin.sub.${id}`) })),
    ...orgs.map((org) => ({ id: `org:${org.id}`, label: org.name, section: t('admin.jobs.orgs') })),
    { id: 'create', label: t('admin.economy.new'), section: t('admin.jobs.orgs') },
  ];
  const selected = view === 'org' ? (jobs.selected === undefined ? undefined : `org:${jobs.selected}`) : view;

  function choose(id: string) {
    if (id.startsWith('org:')) {
      jobs.setSelected(Number(id.slice(4)));
      setView('org');
    } else setView(id as View);
  }

  const detail = view === 'accounts' || view === 'machines' ? (
    <AdminBank key={view} page={view} />
  ) : view === 'garages' ? (
    <AdminGarages />
  ) : (
    <>
      {view === 'terminals' && <JobsTerminals jobs={jobs} />}
      {view === 'create' && <JobsCreate jobs={jobs} />}
      {view === 'org' && (jobs.org
        ? <JobsOrgSheet key={jobs.org.id} jobs={jobs} org={jobs.org} />
        : <p className="text-sm text-dim">{t('admin.economy.pick')}</p>)}
      <JobsMessages jobs={jobs} />
    </>
  );

  return frame(
    <AdminColumn
      search={{ value: query, onChange: setQuery, placeholder: t('admin.economy.search') }}
      items={items}
      selected={selected}
      onSelect={choose}
    />,
    detail,
  );
}
