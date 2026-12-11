import { useMemo, useState } from 'react';
import { Stage } from '../three/Stage';
import { BridgeMesh, type Finish } from '../three/BridgeMesh';
import { useBridge } from '../three/useBridge';
import { hasWebGL } from '../three/webgl';
import { loadCase } from '../three/loadCase';
import { Seg, SliderField, Switch } from '../components/controls';
import { Loader } from '../components/Loader';
import { useT } from '../i18n';
import { ladder, loadToWeight } from '../engineering/capacity';
import { MATERIALS, massSameGeometryG, thermalRetention, type Material } from '../engineering/materials';
import { GEO } from '../engineering/geometry';
import '../styles/materials.css';

type SortKey = 'cap' | 'mass' | 'defl' | 'ratio' | 'price';

const FINISH_OF: Record<string, Finish> = { alu: 'metal', steel: 'metal', cfrp: 'gloss', pla: 'gloss', petg: 'satin', abs: 'matte', pa12: 'matte', pc: 'gloss', petgcf: 'matte', wood: 'matte' };

interface Row {
  m: Material;
  mass: number;
  cap: number;
  fail: number;
  defl: number;
  ratio: number;
  heat: number;
  limited: 'strength' | 'buckling';
}

function Preview({ color, finish }: { color: string; finish: Finish }) {
  const { data, lod } = useBridge({ fullMesh: false });
  const webgl = useMemo(hasWebGL, []);
  if (!webgl) return null;
  return data ? (
    <Stage env="studio" autoRotate camera={[3.2, 1.6, 4.1]} zoom={false} className="mat-stage">
      <BridgeMesh data={data} lod={lod} color={color} finish={finish} />
    </Stage>
  ) : (
    <Loader />
  );
}

export default function Materials() {
  const { t, n } = useT();
  const [bracing, setBracing] = useState(false);
  const [temp, setTemp] = useState(20);
  const [sort, setSort] = useState<SortKey>('cap');
  const [log, setLog] = useState(true);
  const [sel, setSel] = useState('petg');

  const rows: Row[] = useMemo(() => {
    const out = MATERIALS.map((m) => {
      const l = ladder(m, { bracing, tempC: temp });
      const mass = massSameGeometryG(m, bracing);
      const lc = loadCase({ kg: 15, xMm: 125, bracing, material: m.id, tempC: temp });
      const limited: Row['limited'] = l.fail < 0.8 * l.linear - 1e-6 ? 'strength' : 'buckling';
      return { m, mass, cap: l.short, fail: l.fail, defl: lc.maxDeflMm, ratio: loadToWeight(l, mass), heat: thermalRetention(temp, m) / thermalRetention(20, m), limited };
    });
    const key: Record<SortKey, (r: Row) => number> = { cap: (r) => -r.cap, mass: (r) => r.mass, defl: (r) => r.defl, ratio: (r) => -r.ratio, price: (r) => r.m.priceKg * r.mass };
    return out.sort((a, b) => key[sort](a) - key[sort](b));
  }, [bracing, temp, sort]);

  const maxCap = Math.max(...rows.map((r) => r.cap));
  const minCap = Math.min(...rows.map((r) => r.cap));
  const bar = (v: number) => (log ? (Math.log10(v) - Math.log10(minCap) + 0.15) / (Math.log10(maxCap) - Math.log10(minCap) + 0.15) : v / maxCap);
  const selected = MATERIALS.find((m) => m.id === sel)!;
  const selRow = rows.find((r) => r.m.id === sel)!;
  const fmtMass = (g: number) => (g >= 1000 ? `${n(g / 1000, 2)} ${t('unit.kg')}` : `${n(g, 1)} ${t('unit.g')}`);
  const fmtDefl = (d: number) => (d < 0.01 ? '<0,01' : n(d, 2)) + ` ${t('unit.mm')}`;

  return (
    <>
      <header className="container page-title">
        <p className="eyebrow">⬡ {t('nav.materials')}</p>
        <h1>{t('materials.title')}</h1>
        <p>{t('materials.lead')}</p>
      </header>

      <section className="container section tight mat-layout">
        <div className="mat-main">
          <div className="mat-controls">
            <div className="mat-switch"><Switch label={t('materials.ctl.bracing')} checked={bracing} onChange={setBracing} /></div>
            <SliderField label={t('materials.ctl.temp')} value={temp} min={0} max={120} step={1} onChange={setTemp} format={(v) => `${v} ${t('unit.c')}`} />
            <div className="field">
              <span className="field-label">{t('materials.ctl.sort')}</span>
              <Seg value={sort} onChange={setSort} options={(['cap', 'mass', 'defl', 'ratio', 'price'] as SortKey[]).map((k) => ({ id: k, label: t(`materials.sort.${k}`) }))} label={t('materials.ctl.sort')} />
            </div>
            <div className="field">
              <span className="field-label">{t('materials.ctl.scale')}</span>
              <Seg value={log ? 'log' : 'linear'} onChange={(v) => setLog(v === 'log')} options={[{ id: 'linear', label: t('materials.ctl.linear') }, { id: 'log', label: t('materials.ctl.log') }]} label={t('materials.ctl.scale')} />
            </div>
          </div>

          <div className="table-wrap">
            <table className="data mat-table">
              <thead>
                <tr>
                  <th>{t('materials.col.name')}</th><th>{t('materials.col.E')}</th><th>{t('materials.col.rho')}</th><th>{t('materials.col.mass')}</th>
                  <th>{t('materials.col.cap')}</th><th>{t('materials.col.defl')}</th><th>{t('materials.col.ratio')}</th><th>{t('materials.col.heat')}</th><th>{t('materials.col.fdm')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.m.id} className={r.m.id === sel ? 'sel' : ''} onClick={() => setSel(r.m.id)}>
                    <td>
                      <button className="mat-name" aria-pressed={r.m.id === sel} onClick={() => setSel(r.m.id)}>
                        <i style={{ background: r.m.color }} />
                        {t(`materials.names.${r.m.id}`)}
                        {r.m.id === 'petg' && <em className="chip chip-accent">PETG ✓</em>}
                      </button>
                    </td>
                    <td className="num">{n(r.m.E, r.m.E < 10 ? 1 : 0)}</td>
                    <td className="num">{n(r.m.rho, 2)}</td>
                    <td className="num">{fmtMass(r.mass)}</td>
                    <td className="cap-cell">
                      <span className="num">{n(r.cap, r.cap < 100 ? 1 : 0)} {t('unit.kg')}</span>
                      <div className="bar" title={t(`materials.limit.${r.limited}`)}><i style={{ width: `${Math.max(3, bar(r.cap) * 100)}%` }} /></div>
                    </td>
                    <td className="num">{fmtDefl(r.defl)}</td>
                    <td className="num">×{n(r.ratio)}</td>
                    <td className="num">{Math.round(r.heat * 100)}%</td>
                    <td><span className={`chip ${r.m.fdm ? 'chip-ok' : ''}`}>{r.m.fdm ? t('materials.fdm.yes') : t('materials.fdm.no')}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="tag-note">{t('materials.foot')}</p>
        </div>

        <aside className="mat-side">
          <div className="mat-preview">
            <Preview color={selected.id === 'petg' ? '#0b0c0f' : selected.color} finish={FINISH_OF[selected.id] ?? 'satin'} />
          </div>
          <div className="panel panel-pad">
            <h3>{t(`materials.names.${selected.id}`)}</h3>
            <p>{t(`materials.notes.${selected.id}`)}</p>
            <dl className="kv">
              <dt>{t('materials.col.mass')}</dt><dd>{fmtMass(selRow.mass)}</dd>
              <dt>{t('materials.col.cap')}</dt><dd>{n(selRow.cap, 1)} {t('unit.kg')}</dd>
              <dt>{t('studio.load.fail')}</dt><dd>{n(selRow.fail, 1)} {t('unit.kg')}</dd>
              <dt>{t('materials.col.ratio')}</dt><dd>×{n(selRow.ratio)}</dd>
            </dl>
            <div className="btn-row">
              <span className={`chip ${selected.id === 'petg' ? 'chip-accent' : 'chip-warn'}`}>{selected.id === 'petg' ? t('ui.fea') : t('ui.estimate')}</span>
              <span className="chip">{t(`materials.limit.${selRow.limited}`)}</span>
            </div>
          </div>
        </aside>
      </section>

      <section className="container section tight">
        <div className="callout">
          <b>{t('materials.used.h')}</b><br />
          {t('materials.used.p')} ({n(GEO.massPrintedG, 0)} {t('unit.g')} / {n(GEO.massModelG, 1)} {t('unit.g')}).
        </div>
      </section>
    </>
  );
}
