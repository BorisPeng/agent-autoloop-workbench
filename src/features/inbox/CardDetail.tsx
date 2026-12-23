import { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, MessageSquareText, XCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Card } from '../../types/models';
import { Button } from '../../components/ui/Button';
import { Field, Input, Textarea } from '../../components/ui/Field';
import { CardStatusBadge } from '../../components/ui/StatusBadge';
import { Badge } from '../../components/ui/Badge';
import { Dialog } from '../../components/ui/Dialog';
import { useActionMutation } from '../../hooks/queries';
import { useUiStore } from '../../stores/ui.store';
import { formatDate } from '../../utils/format';

export function CardDetail({ card }: { card: Card }) {
  const [choice, setChoice] = useState(card.choice?.toString() ?? '');
  const [text, setText] = useState(card.answer ?? '');
  const [reason, setReason] = useState('');
  const [resolveOpen, setResolveOpen] = useState(false);
  const action = useActionMutation();
  const toast = useUiStore((state) => state.toast);
  const close = useUiStore((state) => state.closeDetail);
  const navigate = useNavigate();
  const open = card.state === 'open';

  useEffect(() => {
    setChoice(card.choice?.toString() ?? '');
    setText(card.answer ?? '');
  }, [card.id, card.choice, card.answer]);

  const submitAnswer = async () => {
    if (card.kind === 'ask' && choice === '' && !text.trim()) {
      toast({ title: '请选择选项或填写回答', tone: 'warning' });
      return;
    }
    try {
      await action.mutateAsync({ kind: 'answer', id: card.id, data: { ...(choice !== '' ? { choice: Number(choice) } : {}), ...(text.trim() ? { text: text.trim() } : {}) } });
      toast({ title: '回答已提交', tone: 'success' });
    } catch (error) {
      toast({ title: '提交失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' });
    }
  };

  const submitResolve = async () => {
    if (!reason.trim()) return;
    try {
      await action.mutateAsync({ kind: 'resolve', id: card.id, data: { reason: reason.trim() } });
      setResolveOpen(false);
      toast({ title: '事项已结案', tone: 'success' });
      close();
    } catch (error) {
      toast({ title: '结案失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' });
    }
  };

  return (
    <div className="card-detail">
      <div className="detail-title-row">
        <div>
          <div className="detail-kicker"><Badge tone={card.kind === 'ask' ? 'amber' : 'blue'}>{card.kind === 'ask' ? '需要决定' : '通知'}</Badge><CardStatusBadge state={card.state} /></div>
          <h3>{card.title}</h3>
        </div>
        <span className="mono detail-id">#{card.id}</span>
      </div>
      <div className="detail-prose">{card.text || '没有补充说明。'}</div>
      <dl className="detail-facts">
        <div><dt>来源规则</dt><dd>{card.rule || '本机'}</dd></div>
        <div><dt>创建时间</dt><dd>{formatDate(card.createdAt, true)}</dd></div>
        {card.lane ? <div><dt>关联事项</dt><dd>{card.lane}</dd></div> : null}
        {card.about ? <div><dt>后续说明</dt><dd>{card.about}</dd></div> : null}
      </dl>

      {open ? (
        <section className="detail-section">
          <h4><MessageSquareText size={14} />{card.kind === 'ask' ? '提交回答' : '确认通知'}</h4>
          {card.kind === 'ask' ? <Field label="选择一个选项" hint="不选择时可以使用文字回答。">
            <select className="input select" value={choice} onChange={(event) => setChoice(event.target.value)}>
              <option value="">使用文字回答</option>
              {card.options.map((option, index) => <option key={`${option}-${index}`} value={index}>{option}{card.recommend === index ? '（推荐）' : ''}</option>)}
            </select>
          </Field> : null}
          <Field label={card.kind === 'ask' ? '文字回答（可选）' : '处理说明（可选）'}>
            <Textarea value={text} onChange={(event) => setText(event.target.value)} rows={5} placeholder="填写你的决定或说明…" />
          </Field>
          <div className="detail-actions">
            <Button variant="danger" onClick={() => setResolveOpen(true)}><XCircle size={14} />直接结案</Button>
            <Button variant="primary" loading={action.isPending} onClick={() => void submitAnswer()}><CheckCircle2 size={14} />{card.kind === 'ask' ? '提交回答' : '确认收到'}</Button>
          </div>
        </section>
      ) : (
        <section className="detail-section">
          <h4>处理结果</h4>
          <div className="detail-prose result">{card.result || card.answer || (card.choice !== null ? card.options[card.choice] : '已处理')}</div>
          {card.by ? <p className="muted">处理人：{card.by} · {formatDate(card.decidedAt || card.closedAt, true)}</p> : null}
        </section>
      )}

      {card.rule ? <Button variant="ghost" size="sm" onClick={() => navigate(`/tasks?selected=${encodeURIComponent(card.rule!)}`)}>查看相关任务<ArrowUpRight size={12} /></Button> : null}

      <Dialog open={resolveOpen} onClose={() => setResolveOpen(false)} title="直接结案" description="结案会关闭这张卡片，不会向 Agent 发送回答。" size="sm" footer={<><Button onClick={() => setResolveOpen(false)}>取消</Button><Button variant="danger" loading={action.isPending} onClick={() => void submitResolve()}>确认结案</Button></>}>
        <Field label="结案原因" required><Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="说明为什么不再需要决定" /></Field>
      </Dialog>
    </div>
  );
}
