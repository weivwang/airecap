'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MAX_NAME } from '@/lib/board';
import { claim, forget, mine, rememberPlan, type Mine } from '@/lib/mine';

/** How long a button keeps saying that something failed. */
const FEEDBACK_MS = 1800;
/** How long 「确认删除」 waits for the second click before it goes back. */
const CONFIRM_MS = 3000;

export interface Standing {
  name: string;
  plan: number;
  rank: number;
  by: string;
}

async function send(method: 'PUT' | 'DELETE', path: string, body: object): Promise<boolean> {
  try {
    const response = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * What sits under a receipt, by who is looking: the person who uploaded it can put it on the
 * board or delete it; someone with a receipt of their own can compare; anyone else is shown how
 * to get one.
 */
export function ReportFooter({ id, plan, standing }: { id: string; plan: number; standing: Standing | null }) {
  const router = useRouter();
  const [viewer, setViewer] = useState<{ key: string | null; mine: Mine | null } | null>(null);
  const [name, setName] = useState('');
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => setViewer({ key: claim(id), mine: mine() }), [id]);
  const key = viewer?.key ?? null;

  useEffect(() => {
    if (!key) return;
    rememberPlan(id, plan);
    // The board shows the persona this receipt shows, so a new plan is written through.
    if (standing && standing.plan !== plan) void send('PUT', `/api/reports/${id}/board`, { key, name: standing.name, plan });
  }, [key, id, plan, standing]);

  // Until the browser's own state is read, show nothing rather than the wrong thing.
  if (!viewer) return <div className="after" />;

  if (!key) {
    const my = viewer.mine;
    return (
      <div className="after">
        {my && my.id !== id ? (
          <Link className="cta" href={`/pk/${my.id}/${id}?q=${plan}${my.plan === null ? '' : `&p=${my.plan}`}`}>和 TA PK</Link>
        ) : (
          <Link className="mine" href="/">打一张我的小票</Link>
        )}
      </div>
    );
  }

  const fail = () => {
    setFailed(true);
    setTimeout(() => setFailed(false), FEEDBACK_MS);
  };

  return (
    <div className="after">
      {standing ? (
        <p className="standing">
          <Link href={standing.by === 'cost' ? '/board' : `/board?by=${standing.by}`}>排行榜第 {standing.rank} 名</Link>
          <button
            type="button"
            onClick={async () => ((await send('DELETE', `/api/reports/${id}/board`, { key })) ? router.refresh() : fail())}
          >
            {failed ? '下榜失败' : '下榜'}
          </button>
        </p>
      ) : (
        <form
          className="seg join"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            if (await send('PUT', `/api/reports/${id}/board`, { key, name, plan })) router.refresh();
            else fail();
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_NAME} placeholder="昵称" aria-label="昵称" />
          <button type="submit" aria-pressed="true">{failed ? '上榜失败' : '上榜'}</button>
        </form>
      )}
      <button
        type="button"
        className="quiet"
        onClick={async () => {
          if (!confirming) {
            setConfirming(true);
            setTimeout(() => setConfirming(false), CONFIRM_MS);
            return;
          }
          if (await send('DELETE', `/api/reports/${id}`, { key })) {
            forget(id);
            router.push('/');
          } else {
            setConfirming(false);
            fail();
          }
        }}
        onBlur={() => setConfirming(false)}
      >
        {confirming ? '确认删除' : '删除报告'}
      </button>
    </div>
  );
}
